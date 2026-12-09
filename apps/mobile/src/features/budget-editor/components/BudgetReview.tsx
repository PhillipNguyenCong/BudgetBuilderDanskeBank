import type { BudgetPlan, BudgetTotals } from '@budget-builder/contracts';
import { monthlyBillAllocation } from '@budget-builder/budget-core/allocations';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Card } from '../../../foundation/components/Card';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { colors, spacing } from '../../../foundation/theme/theme';
import { billFrequencyLabels, formatDkk } from '../../budget-shared';

export function BudgetReview({ plan, totals }: { plan: BudgetPlan; totals: BudgetTotals }) {
  const detailedPots = plan.pots.filter((pot) =>
    pot.type === 'FIXED_EXPENSE' ? pot.rows.length > 0 : pot.rows.length > 1,
  );
  const hasIncomeBreakdown = plan.income.rows.length > 1;
  const hasPossibleBills = plan.pots.some(
    (pot) =>
      pot.type === 'FIXED_EXPENSE' &&
      pot.rows.some((row) => row.suggestionConfidence === 'POSSIBLE'),
  );

  return (
    <Card style={styles.card}>
      <AppText variant="heading" accessibilityRole="header">
        {plan.name}
      </AppText>
      <View style={styles.group}>
        <Figure label="Monthly income" amount={totals.incomeOere} />
        {plan.pots.map((pot) => (
          <Figure
            key={pot.id}
            label={pot.name}
            amount={totals.pots.find((total) => total.id === pot.id)!.allocationOere}
          />
        ))}
      </View>
      <View style={styles.balance}>
        <Figure label="Total allocated" amount={totals.allocatedOere} />
        <Figure label="Left to allocate" amount={totals.unallocatedOere} />
      </View>
      {hasPossibleBills ? (
        <AppText variant="small">Review possible bills in Monthly breakdown before saving.</AppText>
      ) : null}
      {hasIncomeBreakdown || detailedPots.length > 0 ? (
        <Disclosure label="Monthly breakdown">
          {hasIncomeBreakdown ? (
            <View style={styles.group}>
              <AppText variant="label" accessibilityRole="header">
                Income
              </AppText>
              {plan.income.rows.map((row) => (
                <Figure key={row.id} label={row.label} amount={row.amountOere} />
              ))}
            </View>
          ) : null}
          {detailedPots.map((pot) => (
            <View key={pot.id} style={styles.group}>
              <AppText variant="label" accessibilityRole="header">
                {pot.name}
              </AppText>
              {pot.type === 'FIXED_EXPENSE'
                ? pot.rows.map((row) => (
                    <View key={row.id} style={styles.bill}>
                      <Figure label={row.label} amount={row.amountOere} />
                      <AppText variant="small" style={styles.secondary}>
                        {row.carExpense?.basis === 'MONTHLY_RESERVE'
                          ? 'Monthly planning reserve'
                          : billFrequencyLabels[row.frequency ?? 'MONTHLY']}
                        {row.frequency && row.frequency !== 'MONTHLY'
                          ? ` · ${formatDkk(monthlyBillAllocation(row.amountOere, row.frequency))}/month`
                          : ''}
                      </AppText>
                      {row.suggestionConfidence === 'POSSIBLE' ? (
                        <AppText variant="small">Possible bill · recurrence unconfirmed</AppText>
                      ) : null}
                    </View>
                  ))
                : pot.rows.map((row) => (
                    <Figure key={row.id} label={row.label} amount={row.amountOere} />
                  ))}
            </View>
          ))}
        </Disclosure>
      ) : null}
    </Card>
  );
}
function Figure({ label, amount }: { label: string; amount: number }) {
  return (
    <View style={styles.figure}>
      <AppText style={styles.label}>{label}</AppText>
      <AppText variant="label">{formatDkk(amount)}</AppText>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { padding: spacing.large, borderRadius: 16, gap: spacing.medium },
  group: { gap: spacing.small },
  figure: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 8,
  },
  label: { flexShrink: 1 },
  bill: { gap: 2, paddingVertical: spacing.small },
  secondary: { color: colors.muted },
  balance: {
    gap: spacing.small,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingTop: spacing.medium,
  },
});
