import { addTransportation } from './transportation';
import {
  allocateAutoBudget,
  allocateBillsFirst,
  reserveTransportation,
  allocateFromSpendingHistory,
  AutoAllocationError,
  calculateAllocationProgress,
} from '@budget-builder/budget-core/allocations';
import type { BillSuggestions } from '@budget-builder/contracts';
import { amountText, parseAmount, type Draft } from './draft';
import { insertSuggestedBills, remainingBillSuggestions } from './suggestedBills';

export type AutoBudgetEvidence = Pick<
  BillSuggestions,
  'suggestions' | 'notes' | 'spendingHistory' | 'observedMonths' | 'undatedReview'
>;

export function autoAllocationIncome(draft: Draft): number {
  const income = draft.widgets.find((widget) => widget.type === 'INCOME');
  const progress = calculateAllocationProgress(
    income?.rows.map((row) => {
      const parsed = parseAmount(row);
      return parsed.error ? 'invalid' : (parsed.amount ?? null);
    }) ?? [],
    [],
  );
  if (progress.status === 'overflow')
    throw new Error('The combined income is too large. Reduce the amounts and try again.');
  if (progress.status !== 'ready' || progress.incomeOere <= 0)
    throw new Error(
      'Enter a complete, valid monthly take-home income above zero before auto allocation.',
    );
  return progress.incomeOere;
}

export function prepareAutoBills(draft: Draft, data: AutoBudgetEvidence, dismissed: string[]) {
  const fixed = draft.widgets.find((widget) => widget.type === 'FIXED_EXPENSE');
  if (!fixed) throw new Error('Add a Fixed expenses widget before auto allocation.');
  const eligible =
    data.spendingHistory === undefined
      ? data.suggestions
      : data.suggestions.filter(
          (bill) => bill.confidence === 'RECURRING' && bill.frequency && bill.amountOere !== null,
        );
  const candidates = remainingBillSuggestions(draft, eligible, dismissed);
  if (fixed.rows.length + candidates.length > 1000)
    throw new Error('There are too many bills to include automatically. Review your bills first.');
  return insertSuggestedBills(draft, fixed.id, candidates, false);
}

/** Build a new draft in isolation; even an incomplete discovered bill cannot partially apply. */
export function createAutoAllocationDraft(
  draft: Draft,
  data: AutoBudgetEvidence,
  dismissed: string[],
) {
  const incomeOere = autoAllocationIncome(draft);
  let next = prepareAutoBills(draft, data, dismissed);
  let incompleteBills = 0;
  const bills = next.widgets
    .filter((widget) => widget.type === 'FIXED_EXPENSE')
    .flatMap((widget) => widget.rows)
    .flatMap((row) => {
      const parsed = parseAmount(row);
      if (
        !row.label.trim() ||
        parsed.amount === undefined ||
        (row.originalSuggestion?.frequency === null && !row.frequency)
      ) {
        incompleteBills++;
        return [];
      }
      return [{ amountOere: parsed.amount, frequency: row.frequency }];
    });
  const history = data.spendingHistory?.requiresReview ? null : data.spendingHistory;
  const existing = next.widgets.find((w) => w.purpose === 'TRANSPORTATION');
  let reserved;
  if (existing?.rows.some((row) => row.input.trim())) {
    const amounts = existing.rows.map((row) => {
      const parsed = parseAmount(row);
      if (parsed.amount === undefined)
        throw new Error('Complete the Transportation amounts first.');
      return parsed.amount;
    });
    try {
      reserved = reserveTransportation(incomeOere, amounts);
    } catch {
      throw new Error('Review Transportation before allocating the remaining income.');
    }
  }
  const preserved = !!reserved;
  const available = reserved?.remainingIncomeOere ?? incomeOere;
  const suggestedTransport = preserved ? undefined : history?.transportationOere;
  let proposal;
  try {
    proposal = history
      ? allocateFromSpendingHistory(available, bills, {
          ...history,
          transportationOere: suggestedTransport ?? 0,
        })
      : allocateAutoBudget(available, bills);
  } catch (error) {
    if (!(error instanceof AutoAllocationError) || error.code !== 'BILLS_EXCEED_CAPACITY')
      throw new Error(
        'The combined bill amounts are too large. Review your bills before trying again.',
      );
    proposal = allocateBillsFirst(available, bills);
  }
  if (history && 'shortfallOere' in proposal)
    throw new Error(
      'Monthly essentials exceed income. Review income, bills, groceries and transport.',
    );
  const shortfallOere = !('split' in proposal) ? proposal.shortfallOere : 0;
  const base = !('split' in proposal)
    ? {
        split: 'BILLS_FIRST' as const,
        incomeOere,
        fixedExpensesOere: available + proposal.shortfallOere,
        groceriesOere: 0,
        funOere: 0,
        savingsOere: 0,
      }
    : !history && proposal.split === 'HISTORY'
      ? { ...proposal, split: 'BILLS_FIRST' as const }
      : proposal;

  const transportationOere =
    reserved?.transportationOere ??
    (suggestedTransport !== undefined
      ? 'transportationOere' in base
        ? base.transportationOere
        : 0
      : undefined);
  const allocation = { ...base, incomeOere, transportationOere };
  if (transportationOere !== undefined && !existing) next = addTransportation(next);
  const transport = next.widgets.find((w) => w.purpose === 'TRANSPORTATION');
  if (transport && !preserved && (transport.rows.length !== 1 || transportationOere === undefined))
    throw new Error('Enter Transportation amounts before auto allocation.');
  const groceries = next.widgets.find(
    (widget) => widget.type === 'SPENDING' && widget.purpose === 'GROCERIES',
  );
  const fun = next.widgets.find((widget) => widget.type === 'SPENDING' && widget.purpose === 'FUN');
  const savings = next.widgets.filter((widget) => widget.type === 'SAVINGS');
  if (
    !groceries ||
    !fun ||
    savings.length !== 1 ||
    [groceries, fun, ...savings].some((widget) => widget.rows.length !== 1)
  )
    throw new Error(
      'Auto allocation requires one Groceries, one Fun and one Savings amount. Keep additional planning rows manual.',
    );
  const amounts = new Map([
    [groceries.id, allocation.groceriesOere],
    [fun.id, allocation.funOere],
    [savings[0]!.id, allocation.savingsOere],
  ]);
  if (transport && !preserved && transportationOere !== undefined)
    amounts.set(transport.id, transportationOere);
  return {
    allocation,
    shortfallOere,
    incompleteBills,
    usedFallback: data.spendingHistory === null || data.spendingHistory?.requiresReview === true,
    history,
    observedMonths: data.observedMonths,
    undatedReview: data.undatedReview,
    draft: {
      ...next,
      widgets: next.widgets.map((widget) => {
        const amount = amounts.get(widget.id);
        return amount === undefined
          ? widget
          : {
              ...widget,
              rows: widget.rows.map((row) => ({
                ...row,
                input: amountText(amount),
                confirmedAmount: amount,
                original: { ...row.original, label: row.label, amountOere: amount },
                originalSuggestion: { label: row.label, amountOere: amount },
                adjustedByUser: false,
                source: {
                  kind: 'SUGGESTED' as const,
                  recordIds: [],
                  period: history ? { from: history.from, to: history.to } : null,
                  explanation: !history
                    ? 'Estimate based on monthly income and available bills.'
                    : widget.type === 'SAVINGS'
                      ? 'Income remaining after fixed expenses and spending allowances.'
                      : history.completeMonths === 1
                        ? 'Initial estimate from one complete month, adjusted where necessary to fit income after bills.'
                        : 'Median booked spending across complete months, adjusted where necessary to fit income after bills.',
                },
              })),
            };
      }),
    },
  };
}
