import { budgetDateLabel, hasActivityCoverage, isHistorical } from './budgetMonth';
import type { Budget } from '@budget-builder/contracts';
import { useState, type ComponentRef, type RefObject } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { colors, spacing } from '../../../foundation/theme/theme';
import type { SpendingState } from '../hooks/useSpendingSummary';
import { SavedBudgetHeading } from './SavedBudgetHeading';
import { SnapshotNotice } from './SnapshotNotice';

import { SuggestedPotEdit } from '../containers/SuggestedPotEdit';
import { formatDkk } from '../../budget-shared';
import { OverviewTransactions } from '../containers/OverviewTransactions';
import { SpendingProgress } from './SpendingProgress';
import { AllocationDashboard } from './AllocationDashboard';
import { HistoricalBudgetRecap } from './HistoricalBudgetRecap';
import { spendingPeriods, type SpendingPeriod } from './spendingGuide';

export function SavedBudgetOverview({
  budget,
  headingFocusTarget,
  active = true,
  spending = { status: 'loading' },
  onRetrySpending,
  onPlanSaved,
  onOpenPot,
  onOpenActivity,
  onOpenUndated,
}: {
  budget: Budget;
  active?: boolean;
  headingFocusTarget?: RefObject<ComponentRef<typeof View> | null>;
  spending?: SpendingState;
  onPlanSaved?: (() => void) | undefined;
  onRetrySpending?: (() => void) | undefined;
  onOpenPot?: ((budgetId: string, potId: string) => void) | undefined;
  onOpenUndated?: ((budgetId: string) => void) | undefined;
  onOpenActivity?: ((budgetId: string) => void) | undefined;
}) {
  const [period, setPeriod] = useState<SpendingPeriod>('Daily');
  const summary = spending.status === 'ready' ? spending.data : undefined;
  const hasActivity = !!summary && hasActivityCoverage(summary);
  const historical = !!summary && isHistorical(summary);
  const overPlan =
    active &&
    hasActivity &&
    !historical &&
    summary?.pots.find(
      ({ numbers }) =>
        numbers.recordedSpendingOere > numbers.allocationOere + numbers.carriedInOere,
    );
  const overPlanPot = overPlan
    ? budget.plan.pots.find(({ id }) => id === overPlan.potId)
    : undefined;
  const change = active ? summary?.spendingChange : undefined;
  const changedPot = change ? budget.plan.pots.find((pot) => pot.id === change.potId) : undefined;
  const outlook = active ? summary?.cashOutlook : undefined;
  const snapshotNotice = active && spending.status === 'ready' && (
    <SnapshotNotice
      summary={spending.data}
      onOpenActivity={onOpenActivity && (() => onOpenActivity(budget.id))}
      onRefresh={onRetrySpending}
      refreshing={spending.refreshing}
      refreshError={spending.error}
      showAccount={false}
      showActivityDate
    />
  );
  return (
    <View style={styles.content}>
      <View style={styles.dashboard}>
        <SavedBudgetHeading
          budget={budget}
          focusTarget={headingFocusTarget}
          centered={!historical}
        />
        {spending.status === 'ready' ? (
          historical ? (
            <HistoricalBudgetRecap summary={spending.data} hasActivity={hasActivity} />
          ) : (
            <>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="Spending budget period"
                style={styles.periods}
              >
                {spendingPeriods.map((option) => (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: period === option }}
                    onPress={() => setPeriod(option)}
                    style={[styles.period, period === option && styles.selectedPeriod]}
                  >
                    <AppText variant="label">{option}</AppText>
                  </Pressable>
                ))}
              </View>
              <SpendingProgress summary={spending.data} hasActivity={hasActivity} period={period} />
            </>
          )
        ) : spending.status === 'loading' ? (
          <AppText>Loading spending guidance…</AppText>
        ) : (
          <>
            <AppText accessibilityRole="alert">
              Spending unavailable. {spending.message} Your saved plan is still available.
            </AppText>
            {onRetrySpending ? (
              <Button label="Retry spending" variant="secondary" onPress={onRetrySpending} />
            ) : null}
          </>
        )}
        {overPlan && overPlanPot ? (
          <View style={styles.content}>
            <AppText variant="small">
              {overPlanPot.name} is{' '}
              {formatDkk(
                overPlan.numbers.recordedSpendingOere -
                  overPlan.numbers.allocationOere -
                  overPlan.numbers.carriedInOere,
              )}{' '}
              over budget.
            </AppText>
            {onPlanSaved && overPlanPot.rows.length === 1 && budget.totals.unallocatedOere > 0 ? (
              <SuggestedPotEdit
                budget={budget}
                potId={overPlanPot.id}
                excessOere={
                  overPlan.numbers.recordedSpendingOere -
                  overPlan.numbers.allocationOere -
                  overPlan.numbers.carriedInOere
                }
                onSaved={onPlanSaved}
              />
            ) : null}
            {onOpenPot ? (
              <Button
                label={`Review ${overPlanPot.name}`}
                variant="secondary"
                onPress={() => onOpenPot(budget.id, overPlanPot.id)}
              />
            ) : null}
          </View>
        ) : null}
        {change && changedPot ? (
          <AppText variant="small">
            {changedPot.name} spending through {budgetDateLabel(change.currentThrough)} is{' '}
            {formatDkk(Math.abs(change.differenceOere))}
            {change.differenceOere > 0 ? ' higher' : ' lower'} than at the same point last month.
          </AppText>
        ) : null}
        {outlook?.upcoming ? (
          <AppText>
            Upcoming payment: {outlook.upcoming.label}, {formatDkk(outlook.upcoming.amountOere)}
            {' on '}
            {outlook.upcoming.date}.
          </AppText>
        ) : null}
        {outlook?.scheduledBalanceOere != null ? (
          <AppText>
            Projected account balance on {outlook.through}:{' '}
            {formatDkk(outlook.scheduledBalanceOere)}.{' Based on scheduled payments only.'}
            {outlook.firstShortfall
              ? ` The balance could fall below zero on ${outlook.firstShortfall}.`
              : ''}
          </AppText>
        ) : null}
        {historical && snapshotNotice}
        <AllocationDashboard
          budget={budget}
          summary={summary}
          period={period}
          hasActivity={hasActivity}
          onOpenPot={onOpenPot}
        />
      </View>
      {!historical && snapshotNotice}
      {summary?.undatedReviewCount ? (
        <Button
          label={`Review undated records (${summary.undatedReviewCount})`}
          variant="secondary"
          onPress={() => onOpenUndated?.(budget.id)}
        />
      ) : null}
      {summary ? (
        <OverviewTransactions
          key={summary.snapshotVersion}
          summary={summary}
          active={active}
          onRefreshSummary={onRetrySpending}
        />
      ) : (
        <View style={styles.content}>
          <AppText variant="heading" accessibilityRole="header">
            Latest account transactions
          </AppText>
          <AppText>
            {spending.status === 'loading' ? 'Loading transactions…' : 'Transactions unavailable.'}
          </AppText>
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.medium },
  periods: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small },
  period: {
    flexGrow: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.medium,
    backgroundColor: colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  selectedPeriod: { backgroundColor: colors.tint, borderColor: colors.blue },
  dashboard: { gap: spacing.medium },
});
