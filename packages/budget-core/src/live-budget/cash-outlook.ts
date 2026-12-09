import type { PlannedPayment } from '@budget-builder/contracts';

export function scheduledCashOutlook(input: {
  accountId: string;
  bookedBalanceOere: number | null;
  date: string;
  payments: readonly PlannedPayment[];
}) {
  const next = new Date(`${input.date.slice(0, 7)}-01T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1, 0);
  const through = next.toISOString().slice(0, 10);
  const distinct = new Map<string, PlannedPayment>();
  for (const payment of input.payments) {
    if (payment.accountId !== input.accountId || payment.status !== 'SCHEDULED') continue;
    const key = payment.sourceId ?? payment.id;
    const preceding = distinct.get(key);
    if (
      preceding &&
      (preceding.expectedDate !== payment.expectedDate ||
        preceding.amountOere !== payment.amountOere ||
        preceding.direction !== payment.direction)
    )
      return null;
    distinct.set(key, payment);
  }
  const dated = [...distinct.values()].filter(
    (payment) =>
      payment.expectedDate && payment.expectedDate > input.date && payment.expectedDate <= through,
  );
  const nextDebit = dated
    .filter(
      (payment) =>
        payment.direction === 'DEBIT' && payment.amountOere !== null && !payment.issues.length,
    )
    .sort((a, b) => a.expectedDate!.localeCompare(b.expectedDate!))[0];
  const upcoming = nextDebit
    ? {
        date: nextDebit.expectedDate!,
        label: nextDebit.counterparty || nextDebit.text || 'Scheduled payment',
        amountOere: nextDebit.amountOere!,
      }
    : null;
  const complete = [...distinct.values()].every(
    (payment) =>
      payment.expectedDate !== null &&
      (payment.expectedDate <= input.date ||
        payment.expectedDate > through ||
        (payment.amountOere !== null &&
          (payment.direction === 'DEBIT' || payment.direction === 'CREDIT') &&
          !payment.issues.length)),
  );
  let balance = input.bookedBalanceOere === null ? null : BigInt(input.bookedBalanceOere);
  let firstShortfall = balance !== null && balance < 0n ? input.date : null;
  if (complete && balance !== null && dated.length) {
    const daily = new Map<string, bigint>();
    for (const payment of dated) {
      const date = payment.expectedDate!;
      daily.set(
        date,
        (daily.get(date) ?? 0n) +
          BigInt(payment.amountOere!) * (payment.direction === 'DEBIT' ? -1n : 1n),
      );
    }
    for (const [date, change] of [...daily].sort(([a], [b]) => a.localeCompare(b))) {
      balance += change;
      if (balance < 0n) firstShortfall ??= date;
    }
  } else balance = null;
  return {
    through,
    upcoming,
    scheduledBalanceOere:
      balance !== null &&
      balance >= BigInt(Number.MIN_SAFE_INTEGER) &&
      balance <= BigInt(Number.MAX_SAFE_INTEGER)
        ? Number(balance)
        : null,
    firstShortfall: balance === null ? null : firstShortfall,
  };
}
