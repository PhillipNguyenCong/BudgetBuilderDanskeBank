import { monthlySpendingPace, plannedDailyDkk } from '@budget-builder/budget-core/allocations';
import type { SpendingSummary } from '@budget-builder/contracts';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk } from '../../budget-shared';
import { isHistorical, monthLabel } from './budgetMonth';
import { formatGuideDkk } from './spendingGuide';
import { spendingShareLeft } from './spendingShare';

const paceStyles = {
  'on-pace': { label: 'On pace', color: '#167348' },
  'ahead-of-pace': { label: 'Spending faster than planned', color: '#895600' },
  'over-budget': { label: 'Over budget', color: '#AB333D' },
  unavailable: { label: 'Pace unavailable', color: colors.muted },
};

function gaugeArc(fraction: number) {
  const angle = Math.PI * fraction;
  const x = 100 - 90 * Math.cos(angle);
  const y = 100 - 90 * Math.sin(angle);
  return `M 10 100 A 90 90 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)}`;
}

function AllowanceGauge({
  label,
  amount,
  fraction,
  pace,
}: {
  label: string;
  amount: string;
  fraction: number | null;
  pace?: keyof typeof paceStyles | undefined;
}) {
  const { width, fontScale } = useWindowDimensions();
  const availableWidth = Math.min(276, width - 2 * spacing.screen);
  const stack = availableWidth < 244 || fontScale > 1.25 || amount.length > 16;
  const diameter = stack ? Math.min(availableWidth, 180) : availableWidth;
  const percent = fraction === null ? null : Math.round(fraction * 100);
  const status = pace ? paceStyles[pace] : undefined;
  return (
    <View style={styles.summary}>
      <View style={[styles.arc, { width: diameter, height: diameter * 0.55 }]}>
        <View
          style={StyleSheet.absoluteFill}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Svg width="100%" height="100%" viewBox="0 0 200 110">
            {pace === 'on-pace' ? (
              <Defs>
                <LinearGradient
                  id="onPaceArc"
                  x1={10}
                  y1={100}
                  x2={190}
                  y2={100}
                  gradientUnits="userSpaceOnUse"
                >
                  <Stop offset={0} stopColor="#32B98B" />
                  <Stop offset={0.55} stopColor="#53CFA0" />
                  <Stop offset={1} stopColor="#88DFB1" />
                </LinearGradient>
              </Defs>
            ) : null}
            <Path
              d={gaugeArc(1)}
              stroke={colors.line}
              strokeWidth={12}
              strokeLinecap="round"
              fill="none"
            />
            {fraction !== null && fraction > 0 ? (
              <Path
                d={gaugeArc(fraction)}
                stroke={pace === 'on-pace' ? 'url(#onPaceArc)' : (status?.color ?? colors.muted)}
                strokeWidth={12}
                strokeLinecap="round"
                fill="none"
              />
            ) : null}
          </Svg>
        </View>
        {!stack ? (
          <View style={styles.inside}>
            <AppText variant="small" accessibilityRole="header" style={styles.center}>
              {label}
            </AppText>
            <AppText
              variant="title"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={styles.amount}
            >
              {amount}
            </AppText>
          </View>
        ) : null}
      </View>
      {stack ? (
        <>
          <AppText variant="label" accessibilityRole="header" style={styles.center}>
            {label}
          </AppText>
          <AppText variant="title" style={styles.amount}>
            {amount}
          </AppText>
        </>
      ) : null}
      {percent !== null || status ? (
        <View style={styles.metrics}>
          {percent !== null ? (
            <AppText
              variant="small"
              style={styles.center}
              accessibilityLabel={`${percent}% of monthly allowance left`}
            >
              {percent}% left
            </AppText>
          ) : null}
          {status ? (
            <AppText variant="small" style={[styles.center, { color: status.color }]}>
              {status.label}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function SpendingProgress({
  summary,
  hasActivity,
}: {
  summary: SpendingSummary;
  hasActivity: boolean;
}) {
  const { overall, month, daysRemaining, snapshotDate } = summary;
  const historical = isHistorical(summary);
  if (!hasActivity) {
    const total = formatDkk(overall.allocationOere);
    return (
      <View style={styles.summary}>
        <AllowanceGauge
          label={historical ? 'Planned everyday spending' : 'Overall daily plan'}
          amount={
            historical
              ? total
              : `About ${formatGuideDkk(plannedDailyDkk(overall.allocationOere, month))}`
          }
          fraction={null}
        />
        {!historical ? (
          <AppText variant="small" style={styles.secondary}>
            {total} planned this month
          </AppText>
        ) : null}
      </View>
    );
  }

  const fraction = spendingShareLeft(overall);
  const overBudget = overall.overspentOere > 0;
  const { from, to } = summary.quality.coverage;
  const canAssessPace =
    overall.limitations.length === 0 &&
    overall.reviewAffectingCount === 0 &&
    from !== null &&
    from <= `${month}-01` &&
    to !== null &&
    to >= snapshotDate;
  const pace = historical
    ? undefined
    : canAssessPace
      ? monthlySpendingPace(overall, snapshotDate)
      : 'unavailable';
  const amount = historical
    ? formatDkk(overBudget ? overall.overspentOere : overall.remainingOere)
    : `About ${formatGuideDkk(overall.dailyGuideDkk)}`;
  const label = historical
    ? overBudget
      ? `Over budget in ${monthLabel(month)}`
      : `Remaining in ${monthLabel(month)}`
    : 'Overall daily spending guide';

  return (
    <View style={styles.summary}>
      <AllowanceGauge
        label={label}
        amount={amount}
        fraction={overBudget ? 0 : fraction}
        pace={pace}
      />
      {!historical ? (
        <>
          {daysRemaining === 1 ? (
            <AppText variant="small" style={styles.secondary}>
              For the last day of the month
            </AppText>
          ) : null}
          <AppText variant="small" style={styles.center}>
            {overBudget
              ? `${formatDkk(overall.overspentOere)} over your allowance`
              : `${formatDkk(overall.remainingOere)} left this month`}
          </AppText>
        </>
      ) : null}
      {fraction === null ? (
        <AppText variant="small" style={styles.center}>
          No spending allocation
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { alignItems: 'center', gap: spacing.small },
  arc: { alignItems: 'center', justifyContent: 'flex-end' },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: spacing.medium,
    rowGap: spacing.small,
  },
  inside: { width: '72%', alignItems: 'stretch', gap: spacing.small, paddingBottom: spacing.small },
  amount: { color: colors.navy, fontVariant: ['tabular-nums'], textAlign: 'center' },
  center: { textAlign: 'center' },
  secondary: { textAlign: 'center', color: colors.muted },
});
