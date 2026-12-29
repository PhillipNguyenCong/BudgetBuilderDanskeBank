import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBudgetExample, type Transaction } from '@budget-builder/contracts';
import { calculateGuidance, buildSpendingSnapshot } from './index.js';

test('US-06: exact next-seven-day guidance, final day, exhaustion and overspending', () => {
  const result = calculateGuidance(800000, 0, 520000, '2026-10-15');
  assert.equal(result.remainingOere, 280000);
  assert.equal(result.weeklyGuideDkk, 1153);
  assert.equal(result.dailyGuideDkk, 165);
  assert.equal(calculateGuidance(280000, 0, 0, '2026-10-31').weeklyGuideDkk, 2800);
  assert.equal(calculateGuidance(800000, 0, 830000, '2026-10-15').overspentOere, 30000);
  assert.equal(calculateGuidance(800000, 0, 830000, '2026-10-15').weeklyGuideDkk, 0);
  assert.equal(calculateGuidance(10000, 0, 10000, '2026-02-28').dailyGuideDkk, 0);
  assert.equal(calculateGuidance(20000, 0, 0, '2028-02-28').dailyGuideDkk, 100);
  assert.throws(() => calculateGuidance(Number.MAX_SAFE_INTEGER, 1, 0, '2026-10-15'));
});

const transaction = (id: string, text: string, amountOere = 50000): Transaction => ({
  id,
  sourceId: id,
  accountId: 'demo-account',
  date: '2026-10-15',
  dateBasis: 'BOOKED_ON',
  direction: 'DEBIT',
  status: 'BOOKED',
  amountOere,
  original: { amount: null, currency: 'DKK' },
  conversionBasis: 'DKK_AMOUNT',
  text,
  counterparty: null,
  issues: [],
});
const snapshot = (
  transactions: Transaction[],
  corrections: Parameters<typeof buildSpendingSnapshot>[0]['corrections'] = [],
) =>
  buildSpendingSnapshot({
    plan: createBudgetExample.plan,
    accountId: 'demo-account',
    transactions,
    corrections,
    date: '2026-10-15',
    coverage: { from: '2026-10-01', to: '2026-10-15', completeMonths: 0 },
  });

test('US-06: bill matching, unassigned spending and purchases update remaining automatically', () => {
  const before = snapshot([transaction('rent', 'Rent', 900000)]);
  assert.equal(before.overall.recordedSpendingOere, 0);
  const after = snapshot([
    transaction('rent', 'Rent', 900000),
    transaction('shop', 'Grocery shop'),
  ]);
  assert.equal(after.overall.remainingOere, 750000);
  assert.equal(after.activity.find((a) => a.transaction.id === 'shop')!.potId, null);
  assert.equal(after.activity.find((a) => a.transaction.id === 'rent')!.potId, 'bills');
});

test('US-04/06: Groceries and Fun have independent guides; unmatched spending reduces the total without a guessed pot', () => {
  const plan = structuredClone(createBudgetExample.plan);
  const spending = plan.pots.find((pot) => pot.type === 'SPENDING')!;
  if (spending.type !== 'SPENDING') throw new Error('Missing spending fixture');
  spending.purpose = 'FUN';
  spending.name = 'Fun budget';
  spending.rows = [{ id: 'fun-row', label: 'Monthly fun', amountOere: 600000 }];
  plan.pots.unshift({
    ...structuredClone(spending),
    id: 'food',
    purpose: 'GROCERIES',
    name: 'Groceries',
    rows: [{ id: 'food-row', label: 'Groceries', amountOere: 200000 }],
  });
  const result = buildSpendingSnapshot({
    plan,
    accountId: 'demo-account',
    transactions: [
      transaction('food', 'NETTO 165', 10000),
      transaction('cinema', 'Cinema', 20000),
      { ...transaction('uncertain', 'Unknown purchase'), amountOere: null },
    ],
    corrections: [],
    date: '2026-10-15',
    coverage: { from: '2026-10-01', to: '2026-10-15', completeMonths: 0 },
  });
  assert.equal(result.activity.find((item) => item.transaction.id === 'food')!.potId, 'food');
  assert.equal(result.activity.find((item) => item.transaction.id === 'cinema')!.potId, null);
  assert.equal(result.activity.find((item) => item.transaction.id === 'uncertain')!.potId, null);
  assert.equal(result.pots.find((pot) => pot.potId === 'food')!.numbers.remainingOere, 190000);
  assert.equal(result.pots.find((pot) => pot.potId === spending.id)!.numbers.remainingOere, 600000);
  assert.equal(result.overall.remainingOere, 770000);
  assert.equal(
    result.pots.find((pot) => pot.potId === spending.id)!.numbers.reviewAffectingCount,
    2,
  );
});

test('US-04/06: manually named Husleje and Netflix bills use known aliases without merchant metadata', () => {
  const plan = structuredClone(createBudgetExample.plan);
  const fixed = plan.pots.find((pot) => pot.type === 'FIXED_EXPENSE')!;
  fixed.rows = [
    { id: 'rent-alias', label: 'Husleje', amountOere: 900000 },
    { id: 'netflix-alias', label: 'Netflix', amountOere: 9900 },
  ];
  const result = buildSpendingSnapshot({
    plan,
    accountId: 'demo-account',
    transactions: [
      transaction('rent', 'RENT OCTOBER', 900000),
      transaction('netflix', 'NETFLIX.COM', 9900),
      transaction('shop', 'Other purchase'),
    ],
    corrections: [],
    date: '2026-10-15',
    coverage: { from: '2026-10-01', to: '2026-10-15', completeMonths: 0 },
  });
  assert.equal(
    result.activity.find((item) => item.transaction.id === 'rent')!.billRowId,
    'rent-alias',
  );
  assert.equal(
    result.activity.find((item) => item.transaction.id === 'netflix')!.billRowId,
    'netflix-alias',
  );
  assert.equal(result.overall.recordedSpendingOere, 50000);
});

test('US-04/06: a conflicting named payee cannot bypass saved merchant identity through the bill label', () => {
  for (const label of ['Rent', 'Direct debit']) {
    const plan = structuredClone(createBudgetExample.plan);
    const fixed = plan.pots.find((pot) => pot.type === 'FIXED_EXPENSE')!;
    fixed.rows = [
      {
        id: 'provider-a',
        label,
        amountOere: 900000,
        match: {
          merchantKeys: [
            'payee:provider a',
            label === 'Rent' ? 'known:rent' : 'description:direct debit',
          ],
        },
      },
    ];
    const result = buildSpendingSnapshot({
      plan,
      accountId: 'demo-account',
      transactions: [{ ...transaction('other-payee', label), counterparty: 'Provider B' }],
      corrections: [],
      date: '2026-10-15',
      coverage: { from: '2026-10-01', to: '2026-10-15', completeMonths: 0 },
    });
    assert.equal(result.activity[0]!.potId, null);
    assert.equal(result.overall.recordedSpendingOere, 50000);
  }
});

test('US-08/10: transfers, pending movements, credits, duplicates and missing amounts stay distinct', () => {
  const shop = transaction('shop', 'Shop');
  const result = snapshot([
    shop,
    shop,
    { ...transaction('pending', 'Shop'), status: 'PENDING' },
    { ...transaction('transfer', 'Move money'), transferEvidence: 'EXPLICIT_INTERNAL_TRANSFER' },
    { ...transaction('credit', 'Money in'), direction: 'CREDIT' },
  ]);
  assert.equal(result.activity.length, 4);
  assert.equal(result.overall.recordedSpendingOere, 50000);
  assert.equal(result.overall.pendingSpendingOere, 50000);
  assert.equal(result.overall.remainingOere, 700000);
  const incomplete = snapshot([{ ...shop, amountOere: null }]);
  assert.equal(incomplete.overall.remainingOere, 800000);
  assert.ok(incomplete.overall.limitations.length > 0);
  assert.equal(incomplete.overall.weeklyGuideDkk, 3294);
  assert.equal(incomplete.activity.length, 1);
});

test('US-10: ambiguous matches, source collisions, unknown direction/status/date and partial coverage are explicit', () => {
  for (const tx of [
    { ...transaction('a', 'Shop'), direction: 'UNKNOWN' as const },
    { ...transaction('a', 'Shop'), date: null },
  ]) {
    const result = snapshot([tx]);
    assert.equal(typeof result.overall.weeklyGuideDkk, 'number');
    assert.ok(result.overall.limitations.length > 0);
    assert.equal(result.activity[0]!.needsReview, true);
  }
  const unknownStatus = snapshot([{ ...transaction('status', 'Shop'), status: 'UNKNOWN' }]);
  assert.equal(unknownStatus.overall.unconfirmedSpendingOere, 50000);
  assert.equal(unknownStatus.overall.remainingOere, 750000);
  assert.notEqual(unknownStatus.overall.weeklyGuideDkk, null);
  assert.equal(unknownStatus.activity[0]!.needsReview, true);
  const plan = structuredClone(createBudgetExample.plan);
  plan.pots.push({
    ...plan.pots[0]!,
    id: 'other',
    rows: [{ id: 'duplicate-label', label: 'Groceries', amountOere: 0 }],
  });
  const ambiguous = buildSpendingSnapshot({
    plan,
    accountId: 'demo-account',
    transactions: [transaction('a', 'Groceries')],
    corrections: [],
    date: '2026-10-15',
    coverage: { from: '2026-10-02', to: '2026-10-15', completeMonths: 0 },
  });
  assert.equal(ambiguous.activity[0]!.potId, null);
  assert.equal(ambiguous.overall.remainingOere, 750000);
  assert.ok(ambiguous.overall.limitations.some((message) => message.includes('coverage')));
});

test('US-06: pending bills reduce fixed expenses while other pending debits reduce Spending', () => {
  const result = snapshot([
    { ...transaction('rent-pending', 'Husleje', 900000), status: 'PENDING' },
    { ...transaction('shop-pending', 'Coffee', 5000), status: 'PENDING' },
  ]);
  assert.equal(result.overall.recordedSpendingOere, 0);
  assert.equal(result.overall.pendingSpendingOere, 5000);
  assert.equal(result.overall.remainingOere, 795000);
  assert.equal(result.fixedExpenses[0]!.numbers.pendingSpendingOere, 900000);
  assert.equal(result.fixedExpenses[0]!.numbers.remainingOere, 300000);
});

test('US-06/10: pending-to-booked replacement counts once and a cancellation releases it', () => {
  const pending = { ...transaction('pending-version', 'Coffee', 5000), sourceId: 'movement' };
  const booked = {
    ...pending,
    id: 'booked-version',
    status: 'BOOKED' as const,
  };
  const transitioned = snapshot([{ ...pending, status: 'PENDING' }, booked]);
  assert.equal(transitioned.overall.recordedSpendingOere, 5000);
  assert.equal(transitioned.overall.pendingSpendingOere, 0);
  assert.equal(transitioned.overall.remainingOere, 795000);
  assert.equal(transitioned.activity.filter((item) => item.contribution !== 'NONE').length, 1);

  const cancelled = snapshot([
    { ...pending, status: 'PENDING' },
    { ...pending, id: 'cancelled-version', status: 'CANCELLED' },
  ]);
  assert.equal(cancelled.overall.recordedSpendingOere, 0);
  assert.equal(cancelled.overall.pendingSpendingOere, 0);
  assert.equal(cancelled.overall.remainingOere, 800000);
});

test('US-10: a conflicting source id contributes at most one known debit and stays reviewable', () => {
  const issue = {
    code: 'SOURCE_ID_COLLISION',
    field: 'id',
    severity: 'WARNING' as const,
    message: 'Conflicting versions.',
  };
  const result = snapshot([
    { ...transaction('first', 'Coffee', 100), sourceId: 'collision', issues: [issue] },
    { ...transaction('second', 'Coffee', 200), sourceId: 'collision', issues: [issue] },
  ]);
  assert.ok([100, 200].includes(result.overall.recordedSpendingOere));
  assert.notEqual(result.overall.weeklyGuideDkk, null);
  assert.equal(result.activity.filter((item) => item.needsReview).length, 2);
  assert.equal(result.activity.filter((item) => item.contribution === 'BOOKED').length, 1);
});

test('US-06: a confirmed fixed-expense refund restores that fixed pot', () => {
  const refund = { ...transaction('refund', 'Rent refund', 10000), direction: 'CREDIT' as const };
  const result = snapshot(
    [refund],
    [
      {
        transactionId: refund.id,
        sourceId: refund.sourceId,
        revision: 1,
        decision: { kind: 'REFUND', potId: 'bills' },
        updatedAt: '2026-10-15T12:00:00Z',
      },
    ],
  );
  assert.equal(result.fixedExpenses[0]!.numbers.recordedSpendingOere, -10000);
  assert.equal(result.fixedExpenses[0]!.numbers.remainingOere, 1210000);
});

test('US-06: overall guide uses signed combined remainder, not the sum of positive pot guides', () => {
  const plan = structuredClone(createBudgetExample.plan);
  plan.pots[0]!.rows[0]!.amountOere = 10000;
  plan.pots.push({
    ...plan.pots[0]!,
    id: 'transport',
    name: 'Transport',
    rows: [{ id: 'transport-row', label: 'Travel', amountOere: 100000 }],
  });
  const result = buildSpendingSnapshot({
    plan,
    accountId: 'demo-account',
    transactions: [transaction('a', 'Groceries', 30000)],
    corrections: [],
    date: '2026-10-15',
    coverage: { from: '2026-10-01', to: '2026-10-15', completeMonths: 0 },
  });
  assert.equal(result.pots[0]!.numbers.overspentOere, 20000);
  assert.equal(result.overall.remainingOere, 80000);
  assert.equal(result.overall.weeklyGuideDkk, 329);
});

test('US-10: foreign, future and prior-month records cannot alter current-month spending', () => {
  const result = snapshot([
    { ...transaction('foreign', 'Shop'), accountId: 'foreign-account' },
    { ...transaction('future', 'Shop'), date: '2026-10-16' },
    { ...transaction('old', 'Shop'), date: '2026-09-30' },
  ]);
  assert.equal(result.activity.length, 2);
  assert.equal(result.overall.recordedSpendingOere, 0);
  assert.equal(result.overall.remainingOere, 800000);
});

test('US-06: changed source corrections remain reviewable until explicitly replaced or reset', () => {
  const correction = {
    transactionId: 'previous-version',
    sourceId: 'source',
    revision: 1,
    decision: { kind: 'TRANSFER' as const, potId: null },
    updatedAt: '2026-10-15T12:00:00Z',
  };
  const tx = { ...transaction('new-version', 'Shop'), sourceId: 'source' };
  const changed = snapshot([tx], [correction]);
  assert.equal(changed.retainedCorrectionCount, 1);
  assert.equal(changed.activity[0]!.kind, 'UNKNOWN');
  const reset = snapshot(
    [tx],
    [correction, { ...correction, transactionId: tx.id, decision: null }],
  );
  assert.equal(reset.overall.recordedSpendingOere, 50000);
});

test('US-06/10: undated and prior-month debits stay outside current monthly totals', () => {
  const unknownDate = {
    ...transaction('undated', 'Shop', 10000),
    date: null,
    dateBasis: 'UNKNOWN' as const,
    status: 'PENDING' as const,
  };
  const result = snapshot([
    unknownDate,
    unknownDate,
    { ...transaction('old-reservation', 'Shop', 20000), date: '2026-09-27', status: 'PENDING' },
    { ...transaction('future-reservation', 'Shop', 90000), date: '2026-10-16', status: 'PENDING' },
    { ...transaction('cancelled', 'Shop', 90000), date: null, status: 'CANCELLED' },
    {
      ...transaction('transfer', 'Move', 90000),
      date: null,
      status: 'PENDING',
      transferEvidence: 'EXPLICIT_INTERNAL_TRANSFER',
    },
  ]);
  assert.equal(result.overall.pendingSpendingOere, 0);
  assert.equal(result.overall.recordedSpendingOere, 0);
  assert.equal(result.overall.remainingOere, 800000);
  assert.ok(result.overall.limitations.some((x) => x.includes('missing information')));
  assert.equal(result.activity.filter((x) => x.transaction.id === 'undated').length, 1);
});

test('US-10: missing amounts remain unknown while known spending still provides labelled guidance', () => {
  const result = snapshot([
    transaction('known', 'Shop', 12345),
    { ...transaction('missing', 'Shop'), amountOere: null },
  ]);
  assert.equal(result.overall.remainingOere, 787655);
  assert.equal(
    result.activity.find((x) => x.transaction.id === 'missing')!.transaction.amountOere,
    null,
  );
  assert.ok(result.overall.limitations.length > 0);
});

test('US-06/12: an August pending debit stays in August and a linked September booking counts once', () => {
  const pending = {
    ...transaction('reservation', 'Shop', 10000),
    sourceId: 'movement',
    status: 'PENDING' as const,
    date: '2026-08-27',
  };
  const calculate = (date: string, transactions: Transaction[]) =>
    buildSpendingSnapshot({
      plan: createBudgetExample.plan,
      accountId: 'demo-account',
      date,
      transactions,
      corrections: [],
      coverage: { from: '2026-08-01', to: '2026-09-03', completeMonths: 1 },
    });
  assert.equal(calculate('2026-08-31', [pending]).overall.pendingSpendingOere, 10000);
  assert.equal(calculate('2026-09-03', [pending]).overall.pendingSpendingOere, 0);
  const booked = { ...pending, id: 'booked', status: 'BOOKED' as const, date: '2026-09-02' };
  const august = calculate('2026-08-31', [pending, booked]);
  const september = calculate('2026-09-03', [pending, booked]);
  assert.equal(august.overall.pendingSpendingOere, 0);
  assert.equal(august.overall.recordedSpendingOere, 0);
  assert.equal(
    august.activity.find((item) => item.transaction.id === 'reservation')!.exclusionReason,
    'Booked in 2026-09; this reservation is not counted twice.',
  );
  assert.equal(september.overall.recordedSpendingOere, 10000);
  assert.equal(september.overall.pendingSpendingOere, 0);
});

test('US-06/10: a matched release in a later month removes the reservation without creating spending', () => {
  const pending = {
    ...transaction('pending', 'Shop', 10000),
    sourceId: 'release',
    status: 'PENDING' as const,
    date: '2026-08-27',
  };
  const released = { ...pending, id: 'released', date: '2026-09-02', status: 'CANCELLED' as const };
  const august = buildSpendingSnapshot({
    plan: createBudgetExample.plan,
    accountId: 'demo-account',
    date: '2026-08-31',
    transactions: [pending, released],
    corrections: [],
    coverage: { from: '2026-08-01', to: '2026-09-03', completeMonths: 1 },
  });
  assert.equal(august.overall.pendingSpendingOere, 0);
  assert.equal(august.overall.recordedSpendingOere, 0);
  assert.equal(
    august.activity.find((item) => item.transaction.id === 'pending')!.exclusionReason,
    'Released in 2026-09; this reservation does not reduce the budget.',
  );
});

test('US-10: corrections on a superseded reservation remain reviewable on its later booking', () => {
  const pending = {
    ...transaction('pending', 'Shop', 10000),
    sourceId: 'corrected-movement',
    status: 'PENDING' as const,
    date: '2026-08-27',
  };
  const booked = { ...pending, id: 'booked', date: '2026-09-02', status: 'BOOKED' as const };
  const result = buildSpendingSnapshot({
    plan: createBudgetExample.plan,
    accountId: 'demo-account',
    date: '2026-09-03',
    transactions: [pending, booked],
    corrections: [
      {
        transactionId: 'pending',
        sourceId: 'corrected-movement',
        revision: 1,
        decision: { kind: 'TRANSFER', potId: null },
        updatedAt: '2026-08-28T12:00:00Z',
      },
    ],
    coverage: { from: '2026-08-01', to: '2026-09-03', completeMonths: 1 },
  });
  assert.equal(result.activity.find((item) => item.transaction.id === 'booked')!.needsReview, true);
  assert.equal(result.activity.find((item) => item.transaction.id === 'booked')!.kind, 'UNKNOWN');
  assert.equal(result.overall.recordedSpendingOere, 0);
  assert.ok(result.overall.limitations.length > 0);
});

test('US-06: transport purpose survives rename, known trips count once, missing amounts stay outside the category inbox', () => {
  const plan = structuredClone(createBudgetExample.plan);
  const transport = plan.pots.find((p) => p.type === 'SPENDING')!;
  if (transport.type !== 'SPENDING') throw Error();
  transport.purpose = 'TRANSPORTATION';
  transport.name = 'Commuting';
  const transactions = [
    transaction('ride', 'UBER BV', 8611),
    transaction('ticket', 'DSB APP', 4950),
    transaction('fuel', 'Gas station', 35000),
    transaction('charge', 'EV charging', 12000),
    { ...transaction('missing', 'DSB'), amountOere: null },
  ];
  const result = buildSpendingSnapshot({
    plan,
    accountId: 'demo-account',
    transactions,
    corrections: [],
    date: '2026-10-15',
    coverage: { from: '2026-10-01', to: '2026-10-15', completeMonths: 0 },
  });
  assert.equal(result.overall.recordedSpendingOere, 60561);
  assert.equal(result.pots[0]!.numbers.recordedSpendingOere, 60561);
  assert.ok(result.activity.every((row) => row.potId === transport.id));
  assert.equal(result.uncategorized.length, 0);
  assert.equal(snapshot(transactions).uncategorized.length, 4);
});
