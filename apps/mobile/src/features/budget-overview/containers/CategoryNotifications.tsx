import type { SpendingSummary } from '@budget-builder/contracts';
import { useRef, useState, type ComponentRef } from 'react';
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
  summary: SpendingSummary;
  refresh: () => void;
  refreshing: boolean;
  refreshFailed: boolean;
}) {
  const count = summary.uncategorizedCount ?? 0;
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [savedVersion, setSavedVersion] = useState<string>();
  const waiting = savedVersion === summary.snapshotVersion;
  const queue = useBudgetActivity(
    summary.budget.id,
    undefined,
    summary.month,
    summary.snapshotVersion,
    open && !waiting,
    undefined,
    { review: 'uncategorized' },
  );
  const item = queue.items[index];
  const failed = refreshFailed || queue.error || (open && !waiting && !queue.loading && !item);
  const message =
    count === 1 ? '1 transaction needs a category' : count + ' transactions need a category';
  function restoreFocus() {
    if (trigger.current) AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
  }
  function close() {
    setOpen(false);
    setIndex(0);
  }
  function skip() {
    if (index + 1 >= count) {
      close();
      requestAnimationFrame(restoreFocus);
    } else {
      if (index + 1 >= queue.items.length) queue.more();
      setIndex(index + 1);
    }
  }
  const action = refreshing
    ? 'Refreshing…'
    : failed
      ? 'Retry review'
      : open && queue.loading
        ? 'Loading transactions…'
        : 'Review transactions';
  return (
    <>
      <Pressable
        ref={trigger}
        accessibilityRole="button"
        accessibilityLabel={'Notifications. ' + message + '. ' + action}
        disabled={refreshing || (open && queue.loading && !failed)}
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
        <View style={styles.content}>
          <AppText variant="label">Notifications</AppText>
          <AppText variant="small" accessibilityLiveRegion="polite">
            {message}
          </AppText>
          {failed ? (
            <AppText accessibilityRole="alert" variant="small">
              Could not refresh categories.
            </AppText>
          ) : null}
          <AppText variant="label" style={styles.link}>
            {action}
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
      {open && !waiting && !failed && item ? (
        <TransactionCorrection
          key={item.transaction.id}
          budget={summary.budget}
          initial={item}
          review={{ count, skip, month: summary.month, version: summary.snapshotVersion }}
          onClose={close}
          onRestoreFocus={restoreFocus}
          onSaved={() => {
            setSavedVersion(summary.snapshotVersion);
            setIndex(0);
            if (count === 1) close();
            refresh();
          }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.large,
    borderRadius: 18,
    backgroundColor: colors.tint,
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  content: { flex: 1 },
  link: { color: colors.blue, marginTop: spacing.small },
  pressed: { opacity: 0.75 },
});
