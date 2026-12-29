import { plannedDailyDkk, plannedWeeklyDkk } from '@budget-builder/budget-core/allocations';

export const formatGuideDkk = (amount: number) =>
  `${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} kr.`;

export function dailyGuide(amount: number): string {
  return `About ${formatGuideDkk(amount)} per day`;
}

export function weeklyGuide(amount: number, daysRemaining: number): string {
  const period = daysRemaining === 1 ? 'today' : `the next ${Math.min(7, daysRemaining)} days`;
  return `About ${formatGuideDkk(amount)} for ${period}`;
}

export function compactWeeklyGuide(amount: number, daysRemaining: number): string {
  return `About ${formatGuideDkk(amount)} / ${Math.min(7, daysRemaining)} days`;
}

export function plannedSpendingGuide(amountOere: number, month: string, daily: boolean) {
  return daily
    ? { label: 'Daily plan', text: dailyGuide(plannedDailyDkk(amountOere, month)) }
    : {
        label: 'Weekly plan',
        text: `About ${formatGuideDkk(plannedWeeklyDkk(amountOere, month))} per week`,
      };
}
