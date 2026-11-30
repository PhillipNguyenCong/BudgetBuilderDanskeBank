import type { Budget, SpendingSummary } from '@budget-builder/contracts';
export const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
export const isHistorical = (summary: SpendingSummary) =>
  summary.month <
  (summary.currentMonth ??
    summary.availableMonths?.at(-1) ??
    summary.sourceSnapshotDate?.slice(0, 7) ??
    summary.month);

export function monthlySavingsOere(budget: Budget): number {
  const savingsIds = new Set(
    budget.plan.pots.filter((pot) => pot.type === 'SAVINGS').map((pot) => pot.id),
  );
  return budget.totals.pots.reduce(
    (total, pot) => total + (savingsIds.has(pot.id) ? pot.allocationOere : 0),
    0,
  );
}
export const creationMonth = (createdAt: string) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Copenhagen',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date(createdAt));
  return `${parts.find((part) => part.type === 'year')!.value}-${parts.find((part) => part.type === 'month')!.value}`;
};

function outsideActivityCoverage({ month, quality }: SpendingSummary): boolean {
  const { from, to } = quality.coverage;
  return (to !== null && to.slice(0, 7) < month) || (from !== null && from.slice(0, 7) > month);
}

const shortDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function budgetDateLabel(date: string): string {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}

export function hasActivityCoverage(summary: SpendingSummary): boolean {
  const { from, to } = summary.quality.coverage;
  return (
    from !== null &&
    to !== null &&
    from <= summary.snapshotDate &&
    !outsideActivityCoverage(summary)
  );
}

export function activityCoverageMessage(summary: SpendingSummary): string {
  const { to } = summary.quality.coverage;
  const period = monthLabel(summary.month);
  if (to && to.slice(0, 7) < summary.month)
    return `No activity data for ${period}. Latest coverage ends ${budgetDateLabel(to)}.`;
  return outsideActivityCoverage(summary)
    ? `No activity data for ${period}.`
    : `Activity coverage could not be confirmed for ${period}.`;
}
