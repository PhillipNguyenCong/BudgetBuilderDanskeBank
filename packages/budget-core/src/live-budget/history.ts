import { categorizePurchase } from './categorize.js';
import type { BillSuggestion, HistoryMonth, Transaction } from '@budget-builder/contracts';
import type { MerchantPredictor } from './merchant.js';
import { reconcileTransactions } from './reconcile.js';

type Coverage = { from: string | null; to: string | null };
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function historyMonths(coverage: Coverage, date: string): HistoryMonth[] {
  if (!coverage.from || !coverage.to) return [];
  const end = coverage.to < date ? coverage.to : date;
  const year = Number(end.slice(0, 4));
  const month = Number(end.slice(5, 7)) - 1;
  const months: HistoryMonth[] = [];
  let completeMonths = 0;
  for (let offset = 0; completeMonths < 12; offset++) {
    const start = iso(new Date(Date.UTC(year, month - offset, 1)));
    const finish = iso(new Date(Date.UTC(year, month - offset + 1, 0)));
    if (finish < coverage.from || coverage.from > end) break;
    const complete = start >= coverage.from && finish <= end;
    months.push({
      from: start < coverage.from ? coverage.from : start,
      to: finish > end ? end : finish,
      complete,
      groceriesOere: 0,
      funOere: 0,
      fixedExpensesOere: 0,
      review: [],
    });
    if (complete) completeMonths++;
  }
  return months;
}

type HistoryInput = {
  accountId: string;
  predictMerchant?: MerchantPredictor | undefined;
  transactions: readonly Transaction[];
  bills: readonly BillSuggestion[];
  date: string;
  coverage: Coverage;
};

export function analyzeSpendingHistory(input: HistoryInput) {
  const observedMonths = historyMonths(input.coverage, input.date);
  const byMonth = new Map(observedMonths.map((month) => [month.from.slice(0, 7), month]));
  const undatedReview: HistoryMonth['review'] = [];
  let excludedOere = 0n;
  let classifiedOere = 0n;
  let classifiedCount = 0;
  let reviewCount = 0;
  for (const record of reconcileTransactions(input.transactions, input.accountId)) {
    const tx = record.transaction;
    if (
      !record.selected ||
      tx.status !== 'BOOKED' ||
      tx.transferEvidence ||
      tx.direction === 'CREDIT'
    )
      continue;
    const month = tx.date ? byMonth.get(tx.date.slice(0, 7)) : undefined;
    if (tx.date && (!month || tx.date < month.from || tx.date > month.to)) continue;
    const { category, reason } = categorizePurchase(
      tx,
      input.bills,
      input.predictMerchant,
      undefined,
      true,
    );
    if (
      month &&
      tx.direction === 'DEBIT' &&
      tx.amountOere !== null &&
      !record.conflictingSourceVersions &&
      category !== 'NEEDS_REVIEW'
    ) {
      const field =
        category === 'GROCERIES'
          ? 'groceriesOere'
          : category === 'TRANSPORTATION'
            ? 'transportationOere'
            : category === 'FUN'
              ? 'funOere'
              : 'fixedExpensesOere';
      month[field] = (month[field] ?? 0) + tx.amountOere;
      if (!Number.isSafeInteger(month[field]))
        return { observedMonths: [], undatedReview, spendingHistory: null };
      if (month.complete && category !== 'FIXED_EXPENSE') {
        classifiedOere += BigInt(tx.amountOere);
        classifiedCount++;
      }
    } else {
      (month?.review ?? undatedReview).push({
        id: tx.id,
        ...(tx.amountOere === null &&
        tx.direction === 'DEBIT' &&
        !record.conflictingSourceVersions &&
        category !== 'NEEDS_REVIEW'
          ? { category }
          : {}),
        label: tx.counterparty || tx.text || 'Unidentified transaction',
        amountOere: tx.amountOere,
        reason: !tx.date
          ? 'Missing booking date.'
          : record.conflictingSourceVersions
            ? 'Conflicting source records.'
            : tx.direction !== 'DEBIT'
              ? 'Unknown payment direction.'
              : tx.amountOere === null
                ? 'Unknown amount.'
                : reason,
      });
      if (!month || month.complete) {
        reviewCount++;
        if (tx.direction === 'DEBIT' && tx.amountOere !== null)
          excludedOere += BigInt(tx.amountOere);
      }
    }
  }
  const complete = observedMonths.filter((month) => month.complete);
  const median = (key: 'groceriesOere' | 'transportationOere' | 'funOere') => {
    // A month containing only missing fares cannot establish zero transport spending.
    const values = complete
      .filter(
        (month) =>
          key !== 'transportationOere' ||
          month.transportationOere !== undefined ||
          !month.review.some((r) => r.category === 'TRANSPORTATION' && r.amountOere === null),
      )
      .map((month) => month[key] ?? 0)
      .sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return Number(
      (BigInt(values[middle]!) + BigInt(values[Math.floor((values.length - 1) / 2)]!) + 1n) / 2n,
    );
  };
  const spendingHistory =
    complete.length && excludedOere <= BigInt(Number.MAX_SAFE_INTEGER)
      ? {
          from: complete.at(-1)!.from,
          to: complete[0]!.to,
          completeMonths: complete.length,
          groceriesOere: median('groceriesOere'),
          ...(complete.some((m) => m.transportationOere !== undefined)
            ? { transportationOere: median('transportationOere') }
            : {}),
          funOere: median('funOere'),
          excludedOere: Number(excludedOere),
          reviewCount,
          ...(excludedOere > classifiedOere || reviewCount > classifiedCount
            ? { requiresReview: true as const }
            : {}),
        }
      : null;
  return { observedMonths, undatedReview, spendingHistory };
}

/** The aggregate remains available to callers that only need planning amounts. */
export function spendingHistory(input: HistoryInput) {
  return analyzeSpendingHistory(input).spendingHistory;
}
