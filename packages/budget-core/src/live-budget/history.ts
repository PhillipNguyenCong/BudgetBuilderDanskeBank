import type { BillSuggestion, Transaction } from '@budget-builder/contracts';
import { billMatchScore } from '../bills/matching.js';
import { spendingMerchant } from './merchant.js';
import { reconcileTransactions } from './reconcile.js';

const monthStart = (date: Date) => date.toISOString().slice(0, 10);

export function spendingHistory(input: {
  accountId: string;
  transactions: readonly Transaction[];
  bills: readonly BillSuggestion[];
  date: string;
  coverage: { from: string | null; to: string | null };
}) {
  const { from, to } = input.coverage;
  if (!from || !to) return null;
  const end = to < input.date ? to : input.date;
  const year = Number(end.slice(0, 4));
  const month = Number(end.slice(5, 7)) - 1;
  const months = new Map<string, { GROCERIES: bigint; FUN: bigint }>();
  let first = '';
  let last = '';
  for (let offset = 12; offset >= 0 && months.size < 12; offset--) {
    const start = monthStart(new Date(Date.UTC(year, month - offset, 1)));
    const finish = monthStart(new Date(Date.UTC(year, month - offset + 1, 0)));
    if (start < from || finish > end) continue;
    first ||= start;
    last = finish;
    months.set(start.slice(0, 7), { GROCERIES: 0n, FUN: 0n });
  }
  if (months.size < 2) return null;

  let excludedOere = 0n;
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
    const bucket = tx.date && months.get(tx.date.slice(0, 7));
    if (tx.date && !bucket) continue;
    const category = spendingMerchant(tx);
    if (
      bucket &&
      tx.direction === 'DEBIT' &&
      !record.conflictingSourceVersions &&
      input.bills.some((bill) => billMatchScore(tx, bill.match) > 0)
    )
      continue;
    if (
      bucket &&
      tx.direction === 'DEBIT' &&
      !record.conflictingSourceVersions &&
      category &&
      tx.amountOere !== null
    ) {
      bucket[category] += BigInt(tx.amountOere);
    } else {
      reviewCount++;
      if (tx.direction === 'DEBIT' && tx.amountOere !== null) excludedOere += BigInt(tx.amountOere);
    }
  }
  const median = (key: 'GROCERIES' | 'FUN') => {
    const values = [...months.values()]
      .map((value) => value[key])
      .sort((a, b) => (a < b ? -1 : Number(a > b)));
    return (
      (values[Math.floor((values.length - 1) / 2)]! + values[Math.floor(values.length / 2)]! + 1n) /
      2n
    );
  };
  const groceries = median('GROCERIES');
  const fun = median('FUN');
  if ([excludedOere, groceries, fun].some((value) => value > BigInt(Number.MAX_SAFE_INTEGER)))
    return null;
  return {
    from: first,
    to: last,
    completeMonths: months.size,
    groceriesOere: Number(groceries),
    funOere: Number(fun),
    excludedOere: Number(excludedOere),
    reviewCount,
  };
}
