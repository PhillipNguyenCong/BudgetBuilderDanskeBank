import { SavedBudgetModal } from '../components/SavedBudgetModal';
import { Button } from '../../../foundation/components/Button';
import type { ClassifiedTransaction, SpendingSummary } from '@budget-builder/contracts';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
import { useBudgetActivity } from '../hooks/useBudgetActivity';
import { TransactionCorrection } from './TransactionCorrection';

export function CategoryNotifications({
  summary,
  refresh,
  refreshing,
  refreshFailed,
}: {
  summary: SpendingSummary | undefined;
  refresh: () => void;
  refreshing: boolean;
  refreshFailed: boolean;
}) {
  const count = summary ? (summary.uncategorizedCount ?? 0) : undefined;
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [savedVersion, setSavedVersion] = useState<string>();
  const [current, setCurrent] = useState<{
    item: ClassifiedTransaction;
    summary: SpendingSummary;
  }>();
  const waiting = savedVersion !== undefined && savedVersion === summary?.snapshotVersion;
  const queue = useBudgetActivity(
    summary?.budget.id,
    undefined,
    summary?.month,
    summary?.snapshotVersion,
    open && !waiting && !!count,
    undefined,
    { review: 'uncategorized' },
  );
  const candidate = queue.items[index];
  useEffect(() => {
    if (open && !waiting && !current && count && candidate && summary && !queue.loading)
      setCurrent({ item: candidate, summary });
  }, [candidate, count, current, open, queue.loading, summary, waiting]);
  const item = current?.item;
  const failed =
    refreshFailed ||
    queue.error ||
    (open && !!count && !waiting && !queue.loading && !item && !candidate);
  const message =
    count === undefined
      ? refreshFailed
        ? 'Count unavailable'
        : 'Loading notification count…'
      : count === 1
        ? '1 transaction needs a category'
        : count + ' transactions need a category';
  function restoreFocus() {
    if (trigger.current) AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
  }
  function close() {
    setCurrent(undefined);
    setOpen(false);
    setIndex(0);
  }
  function skip() {
    if (index + 1 >= (count ?? 0)) {
      close();
      requestAnimationFrame(restoreFocus);
    } else {
      if (index + 1 >= queue.items.length) queue.more();
      setCurrent(undefined);
      setIndex(index + 1);
    }
  }
  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel={'Notifications. ' + message}
        accessibilityState={{ busy: count === undefined && refreshing }}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        onPress={() => {
          if (failed) {
            refresh();
            queue.reload();
          }
          setIndex(0);
          setOpen(true);
        }}
      >
        <View style={styles.icon}>
          <Svg
            width={22}
            height={22}
            viewBox="0 0 24 24"
            fill="none"
            stroke={colors.blue}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Path d="M5 10a7 7 0 0 1 14 0c0 3 1 5 2 7H3c1-2 2-4 2-7ZM10 20a2.5 2.5 0 0 0 4 0" />
          </Svg>
        </View>
        <AppText variant="label" style={styles.title}>
          Notifications
        </AppText>
        <View
          style={[styles.badge, count ? styles.unread : undefined]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <AppText variant="small" style={count ? styles.unreadText : styles.badgeText}>
            {count ?? '—'}
          </AppText>
        </View>
        <Svg width={18} height={18} viewBox="0 0 18 18">
          <Path
            d="M6 3l6 6-6 6"
            fill="none"
            stroke={colors.blue}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Pressable>
      {open && current && item ? (
        <TransactionCorrection
          key={item.transaction.id}
          budget={current.summary.budget}
          initial={item}
          review={{
            count: count ?? 0,
            skip,
            month: current.summary.month,
            version: current.summary.snapshotVersion,
          }}
          onClose={close}
          onRestoreFocus={restoreFocus}
          onSaved={() => {
            setSavedVersion(summary?.snapshotVersion);
            setCurrent(undefined);
            setIndex(0);
            refresh();
          }}
        />
      ) : open ? (
        <SavedBudgetModal title="Notifications" onClose={close} onRestoreFocus={restoreFocus}>
          <AppText accessibilityLiveRegion="polite">
            {failed
              ? 'Could not load notifications.'
              : count === 0 && !waiting
                ? 'No transactions to categorize'
                : 'Loading transactions…'}
          </AppText>
          {failed ? (
            <Button
              label="Retry"
              onPress={() => {
                refresh();
                queue.reload();
              }}
            />
          ) : null}
          <Button
            label="Close"
            onPress={() => {
              close();
              requestAnimationFrame(restoreFocus);
            }}
          />
        </SavedBudgetModal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    minHeight: 48,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
  icon: { justifyContent: 'center' },
  title: { flex: 1 },
  badge: {
    minWidth: 26,
    minHeight: 24,
    paddingHorizontal: spacing.small,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.tint,
  },
  badgeText: { color: colors.blue, fontVariant: ['tabular-nums'] },
  unread: { backgroundColor: colors.blue },
  unreadText: { color: colors.white, fontVariant: ['tabular-nums'] },
  pressed: { opacity: 0.8 },
});
