import type { SpendingSummary } from '@budget-builder/contracts';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Card } from '../../../foundation/components/Card';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk, widgetColor } from '../../budget-shared';
import { activityCoverageMessage, monthlySavingsOere } from './budgetMonth';

import { SavingsRollover } from './SavingsRollover';

export function HistoricalBudgetRecap({
  summary,
  hasActivity,
}: {
  summary: SpendingSummary;
  hasActivity: boolean;
}) {
  const { overall } = summary;
  const overspent = overall.overspentOere > 0;
  const spendingLabel = !hasActivity
    ? 'Planned everyday spending'
    : overspent
      ? 'Over everyday allowance'
      : 'Everyday spending left';
  const spendingOere = !hasActivity
    ? overall.allocationOere
    : overspent
      ? overall.overspentOere
      : overall.remainingOere;

  return (
    <View style={styles.recap}>
      <AppText variant="heading" accessibilityRole="header">
        Monthly recap
      </AppText>
      <Card style={styles.card}>
        <View style={styles.spending}>
          <AppText variant="label">{spendingLabel}</AppText>
          <AppText variant="title" style={styles.amount}>
            {formatDkk(spendingOere)}
          </AppText>
          {!hasActivity ? (
            <AppText variant="small" style={styles.secondary}>
              {activityCoverageMessage(summary)}
            </AppText>
          ) : null}
        </View>
        <View style={styles.savings}>
          <AppText variant="label">Planned savings</AppText>
          <AppText variant="label" style={styles.amount}>
            {formatDkk(monthlySavingsOere(summary.budget))}
          </AppText>
        </View>
        <SavingsRollover
          summary={summary}
          currentMonth={
            summary.currentMonth ??
            summary.availableMonths?.at(-1) ??
            summary.sourceSnapshotDate?.slice(0, 7) ??
            summary.month
          }
          showSources
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  recap: { gap: spacing.medium },
  card: { padding: spacing.large, gap: spacing.large },
  spending: { gap: spacing.small },
  amount: { color: colors.navy, fontVariant: ['tabular-nums'] },
  savings: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.small,
    padding: spacing.medium,
    borderRadius: 12,
    backgroundColor: widgetColor('SAVINGS').background,
  },
  secondary: { color: colors.muted },
});
