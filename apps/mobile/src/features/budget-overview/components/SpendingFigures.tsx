import { monthLabel } from './budgetMonth';
import { billStatus } from './billStatus';
import type { SpendingNumbers } from '@budget-builder/contracts';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Card } from '../../../foundation/components/Card';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk } from '../../budget-shared';
import { dailyGuide, weeklyGuide } from './spendingGuide';

export function SpendingFigures({
  numbers,
  daysRemaining,
  breakdown = false,
  kind = 'SPENDING',
  historicalMonth,
  preferredGuide = 'weekly',
  showActivityGuide = true,
}: {
  numbers: SpendingNumbers;
  daysRemaining: number;
  breakdown?: boolean;
  kind?: 'SPENDING' | 'FIXED_EXPENSE';
  historicalMonth?: string | undefined;
  preferredGuide?: 'daily' | 'weekly';
  showActivityGuide?: boolean;
}) {
  const status = kind === 'FIXED_EXPENSE' ? billStatus(numbers) : undefined;
  const daily = dailyGuide(numbers.dailyGuideDkk);
  const weekly = weeklyGuide(numbers.weeklyGuideDkk, daysRemaining);
  const [primary, secondary] = preferredGuide === 'daily' ? [daily, weekly] : [weekly, daily];
  const available =
    numbers.remainingOere === null
      ? null
      : kind === 'FIXED_EXPENSE' || historicalMonth
        ? numbers.remainingOere
        : Math.max(0, numbers.remainingOere);
  return (
    <View style={styles.stack}>
      <Card style={styles.primary}>
        <AppText variant="heading" accessibilityRole="header">
          {historicalMonth
            ? `Remaining in ${monthLabel(historicalMonth)}`
            : kind === 'FIXED_EXPENSE'
              ? 'Left for bills this month'
              : 'Left to spend this month'}
        </AppText>
        <AppText variant="title" style={styles.amount}>
          {available === null ? 'Unavailable' : formatDkk(available)}
        </AppText>
        {status ? <AppText variant="label">{status}</AppText> : null}
        {numbers.limitations.length > 0 ? (
          <AppText variant="label">Provisional · Based on known transactions</AppText>
        ) : null}
        {numbers.overspentOere !== null && numbers.overspentOere > 0 ? (
          <AppText variant="label">{formatDkk(numbers.overspentOere)} over your allowance</AppText>
        ) : null}
        {kind === 'SPENDING' && !historicalMonth && showActivityGuide ? (
          <>
            <AppText variant="label">{primary}</AppText>
            <AppText>
              {secondary} · {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} remaining
            </AppText>
          </>
        ) : null}
        {!breakdown ? (
          <>
            <AppText>Booked so far: {formatDkk(numbers.recordedSpendingOere)}</AppText>
            {numbers.pendingSpendingOere > 0 ? (
              <AppText>Pending commitments: {formatDkk(numbers.pendingSpendingOere)}</AppText>
            ) : null}
            {numbers.unconfirmedSpendingOere > 0 ? (
              <AppText>
                Unconfirmed commitments: {formatDkk(numbers.unconfirmedSpendingOere)}
              </AppText>
            ) : null}
          </>
        ) : null}
      </Card>
      {numbers.limitations.length > 0 ? (
        <AppText>Unresolved records may change this amount. Review account activity.</AppText>
      ) : null}
      {numbers.limitations.map((message) => (
        <AppText key={message} accessibilityRole="alert">
          {message}
        </AppText>
      ))}
      {breakdown ? (
        <Card>
          <AppText>Monthly allocation: {formatDkk(numbers.allocationOere)}</AppText>
          <AppText>Carried in: {formatDkk(numbers.carriedInOere)}</AppText>
          <AppText>Booked: {formatDkk(numbers.recordedSpendingOere)}</AppText>
          <AppText>Pending commitments: {formatDkk(numbers.pendingSpendingOere)}</AppText>
          <AppText>Unconfirmed commitments: {formatDkk(numbers.unconfirmedSpendingOere)}</AppText>
        </Card>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  stack: { gap: spacing.medium },
  primary: { backgroundColor: colors.tint },
  amount: { fontVariant: ['tabular-nums'] },
});
