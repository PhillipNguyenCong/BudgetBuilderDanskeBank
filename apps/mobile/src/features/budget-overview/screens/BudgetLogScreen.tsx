import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Screen } from '../../../foundation/components/Screen';
import { BackHeader } from '../../../foundation/components/BackHeader';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { Card } from '../../../foundation/components/Card';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk, widgetColor } from '../../budget-shared';
import { getSpendingSummary } from '../api';
import { useSpendingSummary } from '../hooks/useSpendingSummary';
import { creationMonth, monthLabel, monthlySavingsOere } from '../components/budgetMonth';
import { BudgetLogMonth } from '../components/BudgetLogMonth';

const monthsPerPage = 6;

export function BudgetLogScreen({
  budgetId,
  active = true,
  onBack,
  onOpenMonth,
  load = getSpendingSummary,
}: {
  budgetId: string;
  active?: boolean;
  onBack: () => void;
  onOpenMonth: (month: string) => void;
  load?: typeof getSpendingSummary;
}) {
  const [visibleMonths, setVisibleMonths] = useState(monthsPerPage);
  const result = useSpendingSummary(budgetId || undefined, undefined, active, load);
  const summary = result.state.status === 'ready' ? result.state.data : undefined;
  const [rolloverAmounts, setRolloverAmounts] = useState<Record<string, bigint>>({});
  const snapshotKey = JSON.stringify([
    budgetId,
    summary?.budget.revision,
    summary?.snapshotVersion,
    summary?.month,
  ]);
  const recordRollover = useCallback(
    (month: string, amount: bigint) => {
      const key = `${snapshotKey}/${month}`;
      setRolloverAmounts((previous) =>
        (previous[key] ?? 0n) === amount ? previous : { ...previous, [key]: amount },
      );
    },
    [snapshotKey],
  );
  const start = summary ? (summary.startMonth ?? creationMonth(summary.budget.createdAt)) : '';
  const current = summary?.currentMonth ?? summary?.availableMonths?.at(-1) ?? summary?.month;
  const months = summary
    ? [...(summary.availableMonths ?? [summary.month])]
        .filter((month) => month >= start && (!current || month <= current))
        .sort()
        .reverse()
    : [];
  const monthlySavings = summary ? monthlySavingsOere(summary.budget) : 0;
  const visible = months.slice(0, visibleMonths);
  const firstPastMonth = visible.find((month) => month !== current);
  const rolloverTotal = visible.reduce(
    (total, month) =>
      month === current ? total : total + (rolloverAmounts[`${snapshotKey}/${month}`] ?? 0n),
    0n,
  );
  const plannedTotal = BigInt(monthlySavings) * BigInt(months.length);
  return (
    <Screen>
      <BackHeader title="Budget log" onBack={onBack} />
      {summary ? <AppText variant="label">{summary.budget.plan.name}</AppText> : null}
      {!budgetId ? (
        <AppText accessibilityRole="alert">Select a saved budget to open its log.</AppText>
      ) : result.state.status === 'loading' ? (
        <AppText>Loading budget log…</AppText>
      ) : null}
      {result.state.status === 'error' ? (
        <>
          <AppText accessibilityRole="alert">
            Could not load budget log. {result.state.message}
          </AppText>
          <Button label="Try again" onPress={result.retry} />
        </>
      ) : null}
      {summary ? (
        <>
          {months.length ? (
            <Card style={styles.savings}>
              <AppText variant="label" accessibilityRole="header">
                {rolloverTotal > 0n ? 'Estimated total savings' : 'Total planned savings'}
              </AppText>
              <AppText variant="title" style={styles.amount}>
                {formatDkk(plannedTotal + rolloverTotal)}
              </AppText>
              {rolloverTotal > 0n ? (
                <View style={styles.breakdown}>
                  <View style={styles.figure}>
                    <AppText variant="small">Planned savings</AppText>
                    <AppText variant="label">{formatDkk(plannedTotal)}</AppText>
                  </View>
                  <View style={styles.figure}>
                    <AppText variant="small">Estimated rollover</AppText>
                    <AppText variant="label">{formatDkk(rolloverTotal)}</AppText>
                  </View>
                </View>
              ) : null}
              <AppText variant="small" style={styles.note}>
                {months.length} {months.length === 1 ? 'month' : 'months'} since {monthLabel(start)}
              </AppText>
              {rolloverTotal > 0n ? (
                <AppText variant="small" style={styles.note}>
                  Based on your current plan and activity for the months shown.
                </AppText>
              ) : null}
            </Card>
          ) : null}
          {result.state.status === 'ready' && result.state.error ? (
            <>
              <AppText accessibilityRole="alert">
                Could not refresh the log. Showing the last loaded months.
              </AppText>
              <Button label="Retry budget log" variant="secondary" onPress={result.retry} />
            </>
          ) : null}
          {!months.length ? <AppText>No active months are available yet.</AppText> : null}
          <View style={styles.list}>
            {visible.map((month) => (
              <View key={month} style={styles.list}>
                {month === firstPastMonth ? (
                  <AppText variant="label" accessibilityRole="header">
                    Past months
                  </AppText>
                ) : null}
                <BudgetLogMonth
                  month={month}
                  current={month === current}
                  summary={summary}
                  active={active}
                  load={load}
                  monthlySavings={monthlySavings}
                  onOpen={() => onOpenMonth(month)}
                  onRollover={recordRollover}
                />
              </View>
            ))}
          </View>
          {months.length > visibleMonths ? (
            <Button
              label="Show older months"
              variant="secondary"
              onPress={() => setVisibleMonths((count) => count + monthsPerPage)}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
const styles = StyleSheet.create({
  list: { gap: spacing.medium },
  savings: {
    backgroundColor: widgetColor('SAVINGS').background,
    padding: spacing.large,
    gap: spacing.small,
  },
  breakdown: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.muted,
    paddingTop: spacing.small,
  },
  figure: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    columnGap: spacing.medium,
  },
  note: { color: colors.muted },
  amount: { fontVariant: ['tabular-nums'] },
});
