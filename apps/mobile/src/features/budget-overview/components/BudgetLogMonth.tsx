import { estimatedSavingsRollover } from '@budget-builder/budget-core/allocations';
import { useEffect } from 'react';
import type { SpendingSummary } from '@budget-builder/contracts';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk } from '../../budget-shared';
import type { getSpendingSummary } from '../api';
import { useSpendingSummary } from '../hooks/useSpendingSummary';
import { hasActivityCoverage, monthLabel } from './budgetMonth';
import { spendingShareLeft } from './spendingShare';

export function BudgetLogMonth({
  month,
  current,
  summary,
  active,
  load,
  monthlySavings,
  onOpen,
  onRollover,
}: {
  month: string;
  current: boolean;
  summary: SpendingSummary;
  active: boolean;
  load: typeof getSpendingSummary;
  monthlySavings: number;
  onOpen: () => void;
  onRollover: (month: string, amount: bigint) => void;
}) {
  const useLatest = summary.month === month;
  const { budget } = summary;
  const { state, retry } = useSpendingSummary(
    useLatest ? undefined : budget.id,
    budget.revision,
    active,
    load,
    month,
  );
  const data = useLatest ? summary : state.status === 'ready' ? state.data : undefined;
  const currentMonth = summary.currentMonth ?? summary.availableMonths?.at(-1) ?? summary.month;
  const rollover =
    !current && data?.budget.revision === budget.revision
      ? estimatedSavingsRollover(data, currentMonth).entries.reduce(
          (total, entry) => total + BigInt(entry.amountOere),
          0n,
        )
      : 0n;
  useEffect(() => {
    onRollover(month, rollover);
  }, [month, rollover, onRollover]);
  const rolloverLabel =
    rollover > 0n ? `Estimated rollover to savings · ${formatDkk(rollover)}` : undefined;
  const numbers = data && hasActivityCoverage(data) ? data.overall : undefined;
  const remaining = current && numbers ? spendingShareLeft(numbers) : null;
  const provisional =
    numbers && (numbers.limitations.length > 0 || numbers.reviewAffectingCount > 0);
  const failure =
    !useLatest && (state.status === 'error' || (state.status === 'ready' && !!state.error));
  const spending = numbers
    ? numbers.overspentOere > 0
      ? `${formatDkk(numbers.overspentOere)} over everyday allowance`
      : `${formatDkk(numbers.remainingOere)} left for everyday spending`
    : data
      ? 'Activity coverage unavailable'
      : failure
        ? 'Could not load spending'
        : 'Loading monthly spending…';
  const showSpending =
    !numbers ||
    rollover === 0n ||
    numbers.remainingOere === null ||
    BigInt(numbers.remainingOere) !== rollover;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${monthLabel(month)} budget`}
        accessibilityValue={{
          text: [
            current && 'Current month',
            `Planned savings: ${formatDkk(monthlySavings)}`,
            showSpending && spending,
            rolloverLabel,
            remaining !== null && `${Math.round(remaining * 100)}% of the everyday allowance left`,
            provisional && 'Provisional',
            failure && data && 'Showing last loaded spending',
          ]
            .filter(Boolean)
            .join('. '),
        }}
        onPress={onOpen}
        style={({ pressed }) => [
          styles.card,
          current && styles.current,
          pressed && { opacity: 0.75 },
        ]}
      >
        <View style={styles.heading}>
          <AppText variant="heading">{monthLabel(month)}</AppText>
          {current ? (
            <AppText variant="small" style={styles.secondary}>
              Current month
            </AppText>
          ) : null}
        </View>
        <AppText variant="label">Planned savings · {formatDkk(monthlySavings)}</AppText>
        {showSpending ? <AppText variant="small">{spending}</AppText> : null}
        {rolloverLabel ? <AppText variant="small">{rolloverLabel}</AppText> : null}
        {remaining !== null ? (
          <View
            style={styles.track}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <View
              style={{ height: '100%', width: `${remaining * 100}%`, backgroundColor: colors.blue }}
            />
          </View>
        ) : null}
        {provisional ? (
          <AppText variant="small" style={styles.secondary}>
            Provisional
          </AppText>
        ) : null}
        {failure && data ? (
          <AppText variant="small">Could not refresh. Showing last loaded spending.</AppText>
        ) : null}
        <AppText variant="small" style={styles.link}>
          {current ? 'View dashboard' : 'View recap'}
        </AppText>
      </Pressable>
      {failure ? (
        <Button variant="secondary" label={`Retry ${monthLabel(month)} summary`} onPress={retry} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.large,
    borderRadius: 16,
    backgroundColor: colors.white,
    gap: spacing.small,
  },
  current: { backgroundColor: colors.tint },
  heading: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.small,
  },
  track: { height: 5, borderRadius: 3, overflow: 'hidden', backgroundColor: colors.line },
  secondary: { color: colors.muted },
  link: { color: colors.blue },
});
