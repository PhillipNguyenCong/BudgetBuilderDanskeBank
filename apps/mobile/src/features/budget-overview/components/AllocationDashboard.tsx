import type { Budget, SpendingSummary } from '@budget-builder/contracts';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk, WidgetIcon, widgetColor } from '../../budget-shared';
import { compactWeeklyGuide, dailyGuide, plannedSpendingGuide, weeklyGuide } from './spendingGuide';
import { isHistorical } from './budgetMonth';
import { spendingShareLeft } from './spendingShare';

export function AllocationDashboard({
  budget,
  summary,
  hasActivity,
  onOpenPot,
}: {
  budget: Budget;
  summary: SpendingSummary | undefined;
  hasActivity: boolean;
  onOpenPot: ((budgetId: string, potId: string) => void) | undefined;
}) {
  const { fontScale, width } = useWindowDimensions();
  const { incomeOere, unallocatedOere } = budget.totals;
  const pots = budget.plan.pots.map((pot) => ({
    ...pot,
    purpose: pot.type === 'SPENDING' ? pot.purpose : undefined,
    amount: budget.totals.pots.find(({ id }) => id === pot.id)?.allocationOere,
  }));
  const income = {
    ...budget.plan.income,
    type: 'INCOME' as const,
    amount: incomeOere,
    purpose: undefined,
  };
  const historical = !!summary && isHistorical(summary);
  const twoColumns = !historical && width >= 360 && fontScale <= 1.25;
  const spendingPots = pots.filter(({ type }) => type === 'SPENDING');

  return (
    <View style={styles.stack}>
      {historical && spendingPots.length > 0 ? (
        <AppText variant="label" accessibilityRole="header">
          Spending pots
        </AppText>
      ) : null}
      <View style={historical ? styles.recapList : styles.stack}>
        {spendingPots.map(({ id, name, amount, purpose }, index) => {
          const numbers = hasActivity
            ? summary?.pots.find((pot) => pot.potId === id)?.numbers
            : undefined;
          const fraction = numbers && !historical ? spendingShareLeft(numbers) : null;
          const palette = widgetColor('SPENDING', purpose);
          const daily = purpose === 'GROCERIES';
          const allocation = amount === undefined ? 'Amount unavailable' : formatDkk(amount);
          const value = numbers
            ? numbers.overspentOere > 0
              ? `${formatDkk(numbers.overspentOere)} over allowance`
              : `${formatDkk(numbers.remainingOere)} ${purpose && !historical ? 'left this month' : 'left'}`
            : amount === undefined
              ? allocation
              : `${allocation} planned per month`;
          const planned =
            summary && !historical && !numbers && amount !== undefined
              ? plannedSpendingGuide(amount, summary.month, daily)
              : undefined;
          const period =
            summary && !historical && numbers && summary.daysRemaining > 1
              ? daily
                ? dailyGuide(numbers.dailyGuideDkk)
                : weeklyGuide(numbers.weeklyGuideDkk, summary.daysRemaining)
              : planned?.text;
          const guideFirst = purpose !== undefined && period !== undefined;
          const headline = guideFirst ? period : value;
          const displayHeadline =
            guideFirst && !daily && summary && !historical && numbers && summary.daysRemaining > 1
              ? compactWeeklyGuide(numbers.weeklyGuideDkk, summary.daysRemaining)
              : headline;
          const planLabel = guideFirst ? planned?.label : undefined;
          const supporting = guideFirst
            ? value
            : planned
              ? `${planned.label} · ${planned.text}`
              : period;
          const provisional = numbers?.limitations.length ? 'Provisional' : undefined;
          return (
            <Pressable
              key={id}
              accessibilityRole="button"
              accessibilityLabel={`View ${name} details`}
              accessibilityValue={{
                text: [
                  planLabel,
                  headline,
                  supporting,
                  provisional,
                  fraction !== null && `${Math.round(fraction * 100)}% of monthly allowance left`,
                ]
                  .filter(Boolean)
                  .join(' · '),
              }}
              onPress={() => onOpenPot?.(budget.id, id)}
              style={({ pressed }) =>
                historical
                  ? [styles.recapRow, index > 0 && styles.recapDivider, pressed && styles.pressed]
                  : [
                      styles.spending,
                      { backgroundColor: palette.background },
                      pressed && styles.pressed,
                    ]
              }
            >
              <WidgetIcon type="SPENDING" purpose={purpose} />
              <View style={styles.spendingContent}>
                <AppText variant="label">{name}</AppText>
                {planLabel ? <AppText variant="small">{planLabel}</AppText> : null}
                <AppText variant={historical ? 'body' : 'heading'} style={styles.value}>
                  {displayHeadline}
                </AppText>
                {supporting ? <AppText variant="small">{supporting}</AppText> : null}
                {provisional ? <AppText variant="small">{provisional}</AppText> : null}
                {fraction !== null ? (
                  <View
                    accessible={false}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={styles.track}
                  >
                    <View
                      style={{
                        width: `${fraction * 100}%`,
                        height: '100%',
                        backgroundColor: palette.accent,
                      }}
                    />
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.plan}>
        <AppText variant="label" accessibilityRole="header">
          Monthly plan
        </AppText>
        <View style={twoColumns ? styles.columns : styles.stack}>
          {[
            income,
            ...pots.filter(({ type }) => type === 'FIXED_EXPENSE'),
            ...pots.filter(({ type }) => type === 'SAVINGS'),
          ].map(({ id, name, type, amount }) => {
            const value = amount === undefined ? 'Amount unavailable' : formatDkk(amount);
            const compact = twoColumns && (type === 'INCOME' || type === 'FIXED_EXPENSE');
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={`View ${name} details`}
                accessibilityValue={{ text: `${value}, planned per month` }}
                onPress={() => onOpenPot?.(budget.id, id)}
                style={({ pressed }) => [
                  styles.planRow,
                  compact && styles.compact,
                  { opacity: pressed ? 0.75 : 1 },
                ]}
              >
                <WidgetIcon type={type} />
                <View style={styles.planValue}>
                  <AppText variant="small" style={styles.secondary}>
                    {name}
                  </AppText>
                  <AppText variant="label" style={styles.value}>
                    {value}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
        {unallocatedOere > 0 ? (
          <AppText variant="small">Unallocated · {formatDkk(unallocatedOere)}</AppText>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.medium },
  plan: { gap: spacing.medium, marginTop: spacing.small },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.medium },
  compact: {
    flexBasis: '46%',
    flexGrow: 1,
    maxWidth: '50%',
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  planRow: {
    width: '100%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    padding: spacing.medium,
    borderRadius: 16,
    gap: spacing.medium,
  },
  planValue: { flexShrink: 1 },
  spending: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.medium,
    padding: spacing.large,
    borderRadius: 20,
  },
  spendingContent: { flex: 1, gap: spacing.small },
  recapList: { backgroundColor: colors.white, borderRadius: 16, paddingHorizontal: spacing.medium },
  recapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingVertical: spacing.medium,
  },
  recapDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  pressed: { opacity: 0.75 },
  track: {
    backgroundColor: colors.white,
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: spacing.small,
  },
  secondary: { color: colors.muted },
  value: { fontVariant: ['tabular-nums'] },
});
