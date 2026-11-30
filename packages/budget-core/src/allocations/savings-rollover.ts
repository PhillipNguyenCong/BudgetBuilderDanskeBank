import type { SpendingSummary } from '@budget-builder/contracts';

export function estimatedSavingsRollover(summary: SpendingSummary, currentMonth: string) {
  const { month, budget, quality } = summary;
  const savings = new Map(
    budget.plan.pots.filter((pot) => pot.type === 'SAVINGS').map((pot) => [pot.id, pot.name]),
  );
  const eligible = budget.plan.pots.flatMap((pot) => {
    if (
      pot.type !== 'SPENDING' ||
      !pot.rollover.enabled ||
      pot.rollover.destination !== 'TO_SAVINGS' ||
      !pot.rollover.targetPotId ||
      !savings.has(pot.rollover.targetPotId)
    )
      return [];
    return [{ pot, target: savings.get(pot.rollover.targetPotId)! }];
  });
  if (month >= currentMonth || !eligible.length) return { entries: [], incomplete: false };
  const [year, monthNumber] = month.split('-').map(Number);
  const end = new Date(Date.UTC(year!, monthNumber!, 0)).toISOString().slice(0, 10);
  const { from, to } = quality.coverage;
  if (!from || from > `${month}-01` || !to || to < end || summary.snapshotDate < end) {
    return { entries: [], incomplete: true };
  }
  let incomplete = false;
  const entries = eligible.flatMap(({ pot, target }) => {
    const numbers = summary.pots.find((result) => result.potId === pot.id)?.numbers;
    if (
      !numbers ||
      numbers.remainingOere === null ||
      numbers.limitations.length ||
      numbers.reviewAffectingCount ||
      numbers.pendingSpendingOere ||
      numbers.unconfirmedSpendingOere
    ) {
      incomplete = true;
      return [];
    }
    return numbers.remainingOere > 0
      ? [{ potId: pot.id, source: pot.name, target, amountOere: numbers.remainingOere }]
      : [];
  });
  return { entries, incomplete };
}
