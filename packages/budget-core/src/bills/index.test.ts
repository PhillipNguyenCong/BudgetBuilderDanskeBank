import { analyzeSpendingHistory, spendingHistory } from '../live-budget/history.js';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Transaction } from '@budget-builder/contracts';
import { discoverBills, billMerchantKeys, billMatchScore } from './index.js';
const tx = (id: string, date: string, text: string, amountOere = 9900): Transaction => ({
  id,
  sourceId: id,
  accountId: 'account',
  date,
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
const discover = (transactions: Transaction[]) =>
  discoverBills({
    transactions,
    payments: [],
    accountId: 'account',
    date: '2026-09-03',
    coverage: { from: '2026-07-01', to: '2026-09-03', completeMonths: 2 },
  });
test('US-04: recurrent Rent and Netflix produce exact editable evidence-backed suggestions', () => {
  const result = discover([
    tx('rent1', '2026-07-01', 'Husleje', 800000),
    tx('rent2', '2026-08-01', 'RENT AUGUST', 800000),
    tx('net1', '2026-07-02', 'NETFLIX.COM'),
    tx('net2', '2026-08-02', 'Netflix'),
  ]);
  assert.equal(result.suggestions.length, 2);
  assert.ok(
    result.suggestions.every((s) => s.confidence === 'RECURRING' && s.frequency === 'MONTHLY'),
  );
  const rent = result.suggestions.find((s) => s.label === 'Rent')!;
  assert.equal(rent.amountOere, 800000);
  assert.equal(rent.source.recordIds.length, 2);
  assert.ok(billMatchScore(tx('future', '2026-09-01', 'RENT'), rent.match) > 0);
  assert.deepEqual(
    billMerchantKeys(tx('a', '2026-09-01', 'rent')),
    billMerchantKeys(tx('b', '2026-09-01', 'husleje')),
  );
});
test('US-10: pending, transfers, unknown amounts and source collisions cannot establish a recurring bill', () => {
  const first = tx('first', '2026-07-01', 'Netflix');
  for (const second of [
    { ...tx('second', '2026-08-01', 'Netflix'), status: 'PENDING' as const },
    { ...tx('second', '2026-08-01', 'Netflix'), amountOere: null },
    {
      ...tx('second', '2026-08-01', 'Netflix'),
      transferEvidence: 'EXPLICIT_INTERNAL_TRANSFER' as const,
    },
    {
      ...tx('second', '2026-08-01', 'Netflix'),
      issues: [
        {
          code: 'SOURCE_ID_COLLISION',
          field: null,
          severity: 'WARNING' as const,
          message: 'Conflict',
        },
      ],
    },
  ]) {
    const result = discover([first, second]);
    assert.ok(result.suggestions.every((s) => s.confidence !== 'RECURRING'));
  }
});
test('US-04/10: known pending Rent is offered as a possible bill with pending evidence', () => {
  const result = discover([
    {
      ...tx('rent1', '2026-07-01', 'Husleje', 850000),
      counterparty: 'Karrébolig',
      status: 'PENDING',
    },
    { ...tx('rent2', '2026-08-01', 'Rent', 850000), status: 'PENDING' },
    { ...tx('rent3', '2026-09-01', 'Husleje', 850000), status: 'PENDING' },
  ]);
  const rent = result.suggestions.find((suggestion) => suggestion.label === 'Rent')!;
  assert.equal(result.suggestions.filter((suggestion) => suggestion.label === 'Rent').length, 1);
  assert.equal(rent.confidence, 'POSSIBLE');
  assert.equal(rent.frequency, 'MONTHLY');
  assert.equal(rent.amountOere, 850000);
  assert.match(rent.source.explanation, /pending/i);
});
test('US-04: repeated shopping and two unfamiliar payments are not silently inserted as fixed bills', () => {
  const shopping = discover([
    tx('a', '2026-07-01', 'Shop'),
    tx('b', '2026-07-05', 'Shop'),
    tx('c', '2026-08-01', 'Shop'),
  ]);
  assert.equal(shopping.suggestions.length, 0);
  const unfamiliar = discover([
    tx('a', '2026-07-01', 'Local provider'),
    tx('b', '2026-08-01', 'Local provider'),
  ]);
  assert.equal(unfamiliar.suggestions[0]!.confidence, 'POSSIBLE');
});

test('US-04: different payees remain distinct despite generic descriptions or a shared Rent alias', () => {
  const records = ['Provider A', 'Provider B'].flatMap((counterparty) =>
    ['2026-07-01', '2026-08-01', '2026-09-01'].map((date) => ({
      ...tx(`${counterparty}-${date}`, date, 'Direct debit'),
      counterparty,
    })),
  );
  const result = discover(records);
  assert.equal(result.suggestions.length, 2);
  assert.ok(result.suggestions.every((s) => s.confidence === 'RECURRING'));
  const providerA = result.suggestions.find((s) => s.label === 'Provider A')!;
  assert.equal(
    billMatchScore({ text: 'Direct debit', counterparty: 'Provider B' }, providerA.match),
    0,
  );
  const rent = discover(records.map((record) => ({ ...record, text: 'Rent' })));
  assert.equal(rent.suggestions.length, 2);
  assert.equal(
    billMatchScore(
      { text: 'Husleje', counterparty: 'Provider B' },
      rent.suggestions.find((s) => s.match.merchantKeys.includes('payee:provider a'))!.match,
    ),
    0,
  );
});

test('US-05: dated annual insurance repeats establish a yearly reserve candidate', () => {
  const result = discoverBills({
    accountId: 'account',
    transactions: [
      tx('year-one', '2025-09-03', 'Indboforsikring', 240000),
      tx('year-two', '2026-09-03', 'Indboforsikring', 240000),
    ],
    payments: [],
    date: '2026-09-03',
    coverage: { from: '2025-09-03', to: '2026-09-03', completeMonths: 11 },
  });
  assert.equal(result.suggestions[0]?.frequency, 'YEARLY');
  assert.equal(result.suggestions[0]?.confidence, 'RECURRING');
  assert.equal(result.suggestions[0]?.amountOere, 240000);
  assert.equal(
    discover([tx('single', '2026-09-03', 'Indboforsikring')]).suggestions[0]?.frequency,
    null,
  );
});

test('US-04: history uses only complete months and omits unidentified and duplicate debits', () => {
  const supermarket = tx('netto', '2026-07-05', 'NETTO 100', 4000);
  const result = spendingHistory({
    accountId: 'account',
    transactions: [
      supermarket,
      { ...supermarket, id: 'same-bank-record' },
      tx('lidl', '2026-08-06', 'LIDL', 8000),
      tx('matas', '2026-08-06', 'MATAS', 1001),
      tx('unknown', '2026-07-07', 'Merchant 123', 3000),
      tx('partial', '2026-09-01', 'LIDL', 12345),
    ],
    bills: [],
    date: '2026-09-03',
    coverage: { from: '2026-07-01', to: '2026-09-03' },
  });
  assert.deepEqual(result, {
    from: '2026-07-01',
    to: '2026-08-31',
    completeMonths: 2,
    groceriesOere: 6000,
    funOere: 501,
    excludedOere: 3000,
    reviewCount: 1,
  });
});

test('US-05: bill discovery corroborates yearly bills outside the planning window and skips regular groceries', () => {
  const result = discoverBills({
    accountId: 'account',
    transactions: [
      tx('old-insurance', '2025-08-29', 'Indboforsikring', 240000),
      tx('new-insurance', '2026-08-31', 'Indboforsikring', 240000),
      tx('old-only', '2025-08-29', 'Rejseforsikring', 100000),
      ...['2026-01-02', '2026-04-02', '2026-07-02'].map((date) =>
        tx(`tax-${date}`, date, 'Ejerafgift', 75000),
      ),
      ...['2026-06-08', '2026-07-08', '2026-08-08'].map((date) =>
        tx(`food-${date}`, date, 'NETTO 720', 10000),
      ),
    ],
    payments: [],
    date: '2026-09-10',
    coverage: { from: '2025-08-01', to: '2026-09-10', completeMonths: 13 },
  });
  assert.deepEqual(
    result.suggestions.map((bill) => [bill.label, bill.frequency, bill.confidence]),
    [
      ['Ejerafgift', 'QUARTERLY', 'RECURRING'],
      ['Indboforsikring', 'YEARLY', 'RECURRING'],
    ],
  );
});

test('US-04: newest complete month survives the twelve-month cap and partial dates stay separate', () => {
  const input = {
    accountId: 'account',
    bills: [],
    date: '2026-01-31',
    coverage: { from: '2024-01-01', to: '2026-02-28' },
    transactions: [tx('last', '2026-01-31', 'Netto', 240000)],
  };
  const full = analyzeSpendingHistory(input);
  assert.equal(full.observedMonths.length, 12);
  assert.equal(full.observedMonths[0]?.to, '2026-01-31');
  assert.equal(full.observedMonths.at(-1)?.from, '2025-02-01');
  const short = analyzeSpendingHistory({
    ...input,
    coverage: { from: '2026-01-20', to: '2026-01-31' },
  });
  assert.equal(short.spendingHistory, null);
  assert.equal(short.observedMonths[0]?.groceriesOere, 240000);
  assert.equal(short.observedMonths[0]?.from, '2026-01-20');
  const single = analyzeSpendingHistory({
    ...input,
    coverage: { from: '2026-01-01', to: '2026-01-31' },
  });
  assert.equal(single.spendingHistory?.groceriesOere, 240000);
});
test('US-04: median excludes partial periods, uncertain purchases and isolated bill candidates', () => {
  const transactions = [
    tx('oct', '2025-10-05', 'Netto', 240000),
    tx('nov', '2025-11-05', 'Netto', 260000),
    tx('dec', '2025-12-05', 'Netto', 450000),
    tx('partial', '2026-01-05', 'Netto', 1000000),
    tx('syn', '2025-10-10', 'Bilsyn', 60000),
    { ...tx('unknown', '2025-10-12', 'Unknown'), amountOere: null },
  ];
  const input = {
    accountId: 'account',
    date: '2026-01-12',
    coverage: { from: '2025-10-01', to: '2026-01-12', completeMonths: 3 },
    transactions,
    payments: [],
  };
  const bills = discoverBills(input).suggestions;
  assert.equal(bills.find((b) => b.label === 'Bilsyn')?.frequency, null);
  const history = analyzeSpendingHistory({ ...input, bills });
  assert.equal(history.spendingHistory?.groceriesOere, 260000);
  assert.equal(history.observedMonths[0]?.complete, false);
  assert.deepEqual(
    history.observedMonths.at(-1)?.review.map((r) => [r.id, r.amountOere]),
    [
      ['syn', 60000],
      ['unknown', null],
    ],
  );
});

test('US-04: individual journeys remain variable, passes stay separate and missing fares are not zero', () => {
  const journeys = [
    'DSB APP',
    'UBER BV',
    'DB BAHN',
    'SJ AB',
    'Gasoline',
    'Diesel',
    'EV charging',
  ].map((text, i) => tx('trip' + i, '2026-08-03', text, 1100));
  const transactions = [
    ...journeys,
    { ...tx('missing', '2026-08-05', 'DSB'), amountOere: null },
    tx('food', '2026-08-06', 'Uber Eats'),
    tx('pass', '2026-08-01', 'DSB Pendlerkort', 70000),
  ];
  const pass = {
    ...discover([tx('rent1', '2026-07-01', 'Rent'), tx('rent2', '2026-08-01', 'Rent')])
      .suggestions[0]!,
    match: { merchantKeys: ['description:dsb pendlerkort'] },
  };
  const report = analyzeSpendingHistory({
    accountId: 'account',
    transactions,
    bills: [pass],
    date: '2026-08-31',
    coverage: { from: '2026-08-01', to: '2026-08-31' },
  });
  assert.equal(report.spendingHistory?.transportationOere, 7700);
  assert.equal(report.observedMonths[0]?.fixedExpensesOere, 70000);
  assert.equal(
    report.observedMonths[0]?.review.find((r) => r.id === 'missing')?.category,
    'TRANSPORTATION',
  );
  assert.ok(report.observedMonths[0]?.review.some((r) => r.id === 'food'));
  assert.equal(
    discover(['07', '08', '09'].map((m) => tx(m, '2026-' + m + '-01', 'DSB APP'))).suggestions
      .length,
    0,
  );
});
