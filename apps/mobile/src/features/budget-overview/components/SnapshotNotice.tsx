import {
  activityCoverageMessage,
  budgetDateLabel,
  hasActivityCoverage,
  isHistorical,
  monthLabel,
} from './budgetMonth';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Card } from '../../../foundation/components/Card';
import { colors, spacing } from '../../../foundation/theme/theme';
import { Button } from '../../../foundation/components/Button';
import { ReadMore } from '../../../foundation/components/ReadMore';
import type { SpendingSummary } from '@budget-builder/contracts';
import { AppText } from '../../../foundation/components/AppText';
import { SpendingFigures } from './SpendingFigures';
import { formatDkk } from '../../budget-shared';
export function SnapshotNotice({
  summary,
  onRefresh,
  onOpenActivity,
  refreshing,
  refreshError,
  showAccount = true,
  showActivityDate = false,
}: {
  summary: SpendingSummary;
  onOpenActivity?: (() => void) | undefined;
  onRefresh?: (() => void) | undefined;
  refreshing?: boolean;
  refreshError?: string | null;
  showAccount?: boolean;
  showActivityDate?: boolean;
}) {
  const [showExplanation, setShowExplanation] = useState(false);
  const historical = isHistorical(summary);
  const hasActivity = hasActivityCoverage(summary);
  const { snapshotDate, quality } = summary;
  const coverageEnd = quality.coverage.to;
  const activityThrough = coverageEnd && coverageEnd < snapshotDate ? coverageEnd : snapshotDate;
  return (
    <View style={{ gap: spacing.small }}>
      {showAccount ? (
        <AppText variant="label">
          {summary.account.name}
          {summary.account.maskedIdentifier ? ` · ${summary.account.maskedIdentifier}` : ''}
        </AppText>
      ) : null}
      {historical ? (
        <AppText variant="small">Historical view · Current plan applied</AppText>
      ) : null}
      {showActivityDate && hasActivity ? (
        <AppText variant="small" style={{ color: colors.muted }}>
          {summary.overall.limitations.length || activityThrough < snapshotDate
            ? 'Provisional · '
            : ''}
          Activity through {budgetDateLabel(activityThrough)}
        </AppText>
      ) : null}
      {summary.reviewCount > 0 ? (
        <>
          <AppText accessibilityRole="alert">
            {summary.reviewCount}{' '}
            {summary.reviewCount === 1 ? 'transaction needs' : 'transactions need'} review.
          </AppText>
          {onOpenActivity ? (
            <Button label="Review transactions" variant="secondary" onPress={onOpenActivity} />
          ) : null}
        </>
      ) : null}
      <ReadMore title="About this budget" label="Budget details">
        <AppText variant="label">{monthLabel(summary.month)}</AppText>
        {hasActivity ? (
          <SpendingFigures
            numbers={summary.overall}
            daysRemaining={summary.daysRemaining}
            showActivityGuide={false}
            historicalMonth={historical ? summary.month : undefined}
          />
        ) : (
          <Card style={styles.card}>
            <AppText variant="label">Planned everyday spending</AppText>
            <AppText variant="title">{formatDkk(summary.overall.allocationOere)}</AppText>
            <AppText>{activityCoverageMessage(summary)}</AppText>
          </Card>
        )}
        {onOpenActivity ? (
          <Button label="View monthly transactions" onPress={onOpenActivity} />
        ) : null}
        <Card style={styles.card}>
          <AppText variant="label" accessibilityRole="header">
            Activity data
          </AppText>
          <AppText variant="small">
            Demo data as of {budgetDateLabel(summary.sourceSnapshotDate ?? snapshotDate)}
          </AppText>
          <AppText variant="small">
            Source coverage:{' '}
            {quality.coverage.from ? budgetDateLabel(quality.coverage.from) : 'unknown start'} to{' '}
            {coverageEnd ? budgetDateLabel(coverageEnd) : 'unknown end'}.
          </AppText>
          {historical ? (
            <AppText variant="small">This recap uses your current plan.</AppText>
          ) : null}
          {refreshError ? (
            <AppText accessibilityRole="alert">
              Spending refresh failed. Showing the last loaded snapshot. {refreshError}
            </AppText>
          ) : null}
          {onRefresh ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !!refreshing }}
              disabled={!!refreshing}
              onPress={onRefresh}
              style={styles.action}
            >
              <AppText variant="label" style={styles.link}>
                {refreshing ? 'Refreshing…' : 'Refresh spending'}
              </AppText>
            </Pressable>
          ) : null}
        </Card>
        <Card style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="How spending is calculated"
            accessibilityState={{ expanded: showExplanation }}
            onPress={() => setShowExplanation((open) => !open)}
            style={styles.disclosure}
          >
            <AppText variant="label">How spending is calculated</AppText>
            <AppText accessibilityElementsHidden importantForAccessibility="no" style={styles.link}>
              {showExplanation ? '−' : '+'}
            </AppText>
          </Pressable>
          {showExplanation ? (
            <View style={styles.explanation}>
              <AppText variant="small">
                We subtract booked, pending and unconfirmed spending from your monthly allowance,
                including anything carried in. Confirmed refunds restore money to the pot.
              </AppText>
              {hasActivity && !historical ? (
                <AppText variant="small">
                  Spending pace compares what you’ve used with the share of your allowance for the
                  days elapsed.
                </AppText>
              ) : null}
              {summary.defaultSpendingPotId ? (
                <AppText variant="small">
                  Unmatched spending goes to{' '}
                  {summary.budget.plan.pots.find((pot) => pot.id === summary.defaultSpendingPotId)
                    ?.name ?? 'the default spending pot'}
                  . You can change the category in transactions.
                </AppText>
              ) : null}
              <AppText variant="small">
                Pots are virtual allowances. This demo starts each month with zero carried in.
                Refresh spending reloads the available snapshot. New source data loads when the demo
                backend restarts.
              </AppText>
              {summary.retainedCorrectionCount > 0 ? (
                <AppText variant="small">
                  Earlier corrections retained for changed or missing records:{' '}
                  {summary.retainedCorrectionCount}.
                </AppText>
              ) : null}
            </View>
          ) : null}
        </Card>
      </ReadMore>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.large, gap: spacing.small },
  action: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  link: { color: colors.blue },
  disclosure: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.medium,
  },
  explanation: { gap: spacing.medium },
});
