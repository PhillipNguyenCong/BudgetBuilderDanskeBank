import { useEffect, useRef, useState } from 'react';
import { DemoTimelineSchema } from '@budget-builder/contracts';
import { requestJson, ApiError } from '../../../lib/api';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { Card } from '../../../foundation/components/Card';
import { Screen } from '../../../foundation/components/Screen';

export function DemoSettings() {
  const [timeline, setTimeline] = useState<ReturnType<typeof DemoTimelineSchema.parse>>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const path = '/api/v1/demo/timeline';
  useEffect(() => {
    const controller = new AbortController();
    void requestJson(path, DemoTimelineSchema, controller.signal).then(setTimeline, (error) => {
      if (!controller.signal.aborted)
        setMessage(
          error instanceof ApiError && error.status === 404
            ? 'The demo timeline requires the built-in synthetic account.'
            : 'Could not load the demo date. Reopen this screen to try again.',
        );
    });
    return () => controller.abort();
  }, []);
  async function change(action: 'next' | 'reset' | 'toggle-delay') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage('');
    try {
      setTimeline(
        await requestJson(path, DemoTimelineSchema, undefined, undefined, {
          method: 'POST',
          body: { action },
          resourceLabel: 'demo timeline',
        }),
      );
    } catch {
      setMessage('Could not confirm the change. Reopen this screen to check the demo date.');
      setTimeline(undefined);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        More
      </AppText>
      <Card>
        <AppText variant="heading" accessibilityRole="header">
          Demo timeline
        </AppText>
        {timeline ? (
          <>
            <AppText accessibilityLiveRegion="polite">Demo date {timeline.date}</AppText>
            <AppText>
              {timeline.delayed
                ? 'Account data stops on 30 November.'
                : 'Synthetic account data is up to date.'}
            </AppText>
            <Button
              label="Next day"
              disabled={busy || !timeline.canAdvance}
              onPress={() => void change('next')}
            />
            <Button
              label={
                timeline.delayed ? 'Restore current account data' : 'Simulate delayed account data'
              }
              disabled={busy}
              onPress={() => void change('toggle-delay')}
              variant="secondary"
            />
            <Button
              label="Reset demo date"
              disabled={busy}
              onPress={() => void change('reset')}
              variant="secondary"
            />
            <AppText variant="small">Open Budget to see the effect on your plan.</AppText>
          </>
        ) : (
          <AppText accessibilityLiveRegion="polite">{message || 'Loading demo date…'}</AppText>
        )}
      </Card>
    </Screen>
  );
}
