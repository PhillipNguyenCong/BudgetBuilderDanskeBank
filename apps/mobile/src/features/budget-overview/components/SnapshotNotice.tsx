import {
  activityCoverageMessage,
  budgetDateLabel,
  hasActivityCoverage,
  isHistorical,
} from './budgetMonth';
import { View } from 'react-native';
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
      {isHistorical(summary) ? (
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
        <AppText>Demo data as of {summary.sourceSnapshotDate ?? summary.snapshotDate}</AppText>
        {onRefresh ? (
          <Button
            label={refreshing ? 'Refreshing…' : 'Refresh spending'}
            onPress={onRefresh}
            disabled={!!refreshing}
            variant="secondary"
          />
        ) : null}
        {refreshError ? (
          <AppText accessibilityRole="alert">
            Spending refresh failed. Showing the last loaded snapshot. {refreshError}
          </AppText>
        ) : null}
        {onOpenActivity ? (
          <Button label="View monthly transactions" onPress={onOpenActivity} variant="secondary" />
        ) : null}
        {hasActivity ? (
          <SpendingFigures
            numbers={summary.overall}
            daysRemaining={summary.daysRemaining}
            showActivityGuide={false}
            historicalMonth={isHistorical(summary) ? summary.month : undefined}
          />
        ) : (
          <>
            <AppText>{activityCoverageMessage(summary)}</AppText>
            <AppText>
              Planned everyday spending · {formatDkk(summary.overall.allocationOere)}
            </AppText>
          </>
        )}
        <AppText variant="small">
          Source coverage: {summary.quality.coverage.from ?? 'unknown start'} to{' '}
          {summary.quality.coverage.to ?? 'unknown end'}.
        </AppText>
        <AppText variant="small">
          Current plan applied to {summary.month}; this is a reconstructed view, not a closed
          monthly result. Zero opening carry-in is configured for this demonstration; rollover has
          not been applied. Source data refreshes only when the backend restarts.
        </AppText>
        {summary.defaultSpendingPotId ? (
          <AppText variant="small">
            Unmatched spending defaults to{' '}
            {summary.budget.plan.pots.find((p) => p.id === summary.defaultSpendingPotId)?.name}.
            Automatic classifications can be corrected.
          </AppText>
        ) : null}
        <AppText>
          Pots divide your account money without making transfers. Planned allocations and spending
          guidance are not bank balances or card limits.
        </AppText>
        <AppText>
          Remaining = allocation + carried in − booked − pending − unconfirmed. Confirmed refunds
          restore the selected pot.
        </AppText>
        {hasActivity && !isHistorical(summary) ? (
          <AppText>
            Spending pace compares spending and known commitments with the share of your monthly
            allowance for the days elapsed through the snapshot date.
          </AppText>
        ) : null}
        <AppText>
          Bill amounts are per payment; monthly equivalents are planning allocations, not additional
          payments. Payment scheduling, cash-flow forecasts, accumulated balances and month-end
          processing are not available yet.
        </AppText>
        <AppText>Last saved: {summary.budget.updatedAt.slice(0, 10)}</AppText>
        {summary.retainedCorrectionCount > 0 ? (
          <AppText>
            {summary.retainedCorrectionCount} earlier corrections are retained for source records
            that changed or are no longer present.
          </AppText>
        ) : null}
      </ReadMore>
    </View>
  );
}
