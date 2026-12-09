import { writeFileSync } from 'node:fs';
import {
  billPredictor,
  discoverBills,
  monthlyBillAllocation,
  trainBillModel,
  type BillSequence,
} from '../packages/budget-core/src/index.js';
import type { BillFrequency, Transaction } from '@budget-builder/contracts';

type Scenario = {
  provider: string;
  text: string;
  months: number[];
  amounts: number[];
  label: BillSequence['label'];
  frequency: BillFrequency | null;
};
function scenarios(provider: string): Scenario[] {
  const agreement = (
    text: string,
    label: Scenario['label'],
    months: number[],
    amounts: number[],
    frequency: BillFrequency | null,
  ) => ({ provider: `${provider} ${label}`, text, label, months, amounts, frequency });
  return [
    agreement('Husleje', 'RENT', [1, 2, 3], [650000], 'MONTHLY'),
    agreement('Indboforsikring', 'INSURANCE', [0, 12], [240000], 'YEARLY'),
    agreement('Rejseforsikring', 'INSURANCE', [8], [180000], null),
    agreement('Elforbrug', 'UTILITIES', [2, 3, 4], [45200, 61500, 51000], 'MONTHLY'),
    agreement('Mobilabonnement', 'TELECOM', [4, 5, 6], [14900], 'MONTHLY'),
    { ...agreement('Headphones', 'PURCHASE', [5], [69900], null), provider: provider + ' TELECOM' },
    agreement('Streaming subscription', 'SUBSCRIPTION', [5, 6], [9900], 'MONTHLY'),
    agreement('Serviceaftale', 'OTHER_FIXED', [3, 6, 9], [45000], 'QUARTERLY'),
    agreement('NETTO 057', 'PURCHASE', [2, 3, 4], [12000], null),
  ];
}
function transactions(s: Scenario): Transaction[] {
  return s.months.map((month, i) => ({
    id: `${s.provider}-${s.text}-${i}`,
    sourceId: null,
    accountId: 'demo',
    date: new Date(Date.UTC(2025, month, 5)).toISOString().slice(0, 10),
    dateBasis: 'BOOKED_ON',
    direction: 'DEBIT',
    status: 'BOOKED',
    amountOere: s.amounts[i % s.amounts.length]!,
    original: { amount: null, currency: 'DKK' },
    conversionBasis: 'DKK_AMOUNT',
    text: s.text,
    counterparty: s.provider,
    issues: [],
  }));
}
const groups = ['North', 'South', 'West'].map(scenarios);
// Neutral provider identifiers prevent category names leaking through counterparty features.
for (const group of groups) {
  const providers = new Map<string, string>();
  for (const scenario of group) {
    const key = scenario.provider;
    if (!providers.has(key)) providers.set(key, key.split(' ')[0] + ' ' + providers.size);
    scenario.provider = providers.get(key)!;
  }
}
const training = (cases: Scenario[]) =>
  cases.map((s) => ({ label: s.label, bookings: transactions(s) }));
function evaluate(useModel: boolean) {
  let detected = 0,
    falseBills = 0,
    reserveErrorOere = 0,
    wrongSubtype = 0;
  for (const held of groups) {
    const predictBill = useModel
      ? billPredictor(trainBillModel(training(groups.filter((g) => g !== held).flat())))
      : undefined;
    const movements = held.flatMap(transactions);
    const suggestions = discoverBills({
      accountId: 'demo',
      transactions: movements,
      payments: [],
      date: '2026-01-05',
      coverage: { from: '2025-01-01', to: '2026-01-05', completeMonths: 12 },
      predictBill,
    }).suggestions;
    for (const s of held) {
      const rows = transactions(s);
      const suggestion = suggestions.find((b) => b.source.recordIds.includes(rows[0]!.id));
      const confirmed =
        suggestion?.confidence === 'RECURRING' &&
        suggestion.frequency &&
        suggestion.amountOere !== null
          ? suggestion
          : null;
      if (confirmed && s.frequency) detected++;
      if (confirmed && !s.frequency) falseBills++;
      if (suggestion && s.label !== 'PURCHASE' && suggestion.subtype !== s.label) wrongSubtype++;
      const expected = s.frequency
        ? monthlyBillAllocation(rows.at(-1)!.amountOere!, s.frequency)
        : 0;
      const actual = confirmed
        ? monthlyBillAllocation(confirmed.amountOere!, confirmed.frequency!)
        : 0;
      reserveErrorOere += Math.abs(expected - actual);
    }
  }
  return { detected, falseBills, reserveErrorOere, wrongSubtype };
}
const baseline = evaluate(false),
  candidate = evaluate(true);
const improved =
  candidate.detected > baseline.detected &&
  candidate.falseBills <= baseline.falseBills &&
  candidate.reserveErrorOere <= baseline.reserveErrorOere;
console.log(
  JSON.stringify(
    { syntheticSequences: groups.flat().length, baseline, candidate, improved },
    null,
    2,
  ),
);
if (process.argv[2]) {
  if (!improved) throw new Error('Candidate did not pass the comparison.');
  writeFileSync(
    process.argv[2],
    JSON.stringify(trainBillModel(training(groups.flat())), null, 2) + '\n',
    { flag: 'wx' },
  );
}
