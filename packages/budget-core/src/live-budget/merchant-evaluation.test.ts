import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spendingMerchant } from './merchant.js';

type Category = 'GROCERIES' | 'FUN';
type Example = { merchant: string; text: string; category: Category; oere: number };
const examples: Example[] = [
  { merchant: 'Netto', text: 'Netto Dagligvarer', category: 'GROCERIES', oere: 19000 },
  { merchant: 'Lidl', text: 'Lidl Dagligvarer', category: 'GROCERIES', oere: 11000 },
  { merchant: 'Test Market', text: 'Test Market Dagligvarer', category: 'GROCERIES', oere: 4200 },
  { merchant: 'Matas', text: 'Matas Butik', category: 'FUN', oere: 30000 },
  { merchant: 'IKEA', text: 'IKEA Butik', category: 'FUN', oere: 67000 },
  { merchant: 'Test Shop', text: 'Test Shop Butik', category: 'FUN', oere: 5500 },
  { merchant: 'Test Food Hall', text: 'Test Food Hall Butik', category: 'GROCERIES', oere: 9900 },
];

const words = (text: string) => new Set(text.toLowerCase().match(/\p{L}+/gu) ?? []);
const categories = ['GROCERIES', 'FUN'] as const;

function train(rows: Example[]) {
  const frequencies = Object.fromEntries(
    categories.map((category) => {
      const group = rows.filter((row) => row.category === category);
      const counts = new Map<string, number>();
      for (const row of group) {
        for (const word of words(row.text)) counts.set(word, (counts.get(word) ?? 0) + 1);
      }
      return [category, { counts, size: group.length }];
    }),
  ) as Record<Category, { counts: Map<string, number>; size: number }>;
  return (text: string) => {
    const scores = categories.map((category) => {
      const { counts, size } = frequencies[category];
      return [...words(text)].reduce((score, word) => score + (counts.get(word) ?? 0) / size, 0);
    });
    const margin = scores[0]! - scores[1]!;
    return Math.abs(margin) < 0.5 ? null : margin > 0 ? 'GROCERIES' : 'FUN';
  };
}

function evaluate(predict: (example: Example) => Category | null) {
  const rows = examples.map((example) => ({ ...example, prediction: predict(example) }));
  const metrics = categories.map((category) => {
    const correct = rows.filter(
      (row) => row.prediction === category && row.category === category,
    ).length;
    const predicted = rows.filter((row) => row.prediction === category).length;
    return {
      category,
      precision: predicted ? correct / predicted : null,
      recall: correct / rows.filter((row) => row.category === category).length,
    };
  });
  return {
    metrics,
    reviewRate: rows.filter((row) => row.prediction === null).length / rows.length,
    misallocatedOere: rows.reduce(
      (sum, row) => sum + (row.prediction && row.prediction !== row.category ? row.oere : 0),
      0,
    ),
  };
}

test('NFR-07: experimental merchant classifier reports held-out results beside lookup', (context) => {
  const baseline = evaluate((row) =>
    spendingMerchant({ text: row.text, counterparty: row.merchant }),
  );
  const trained = evaluate((row) =>
    train(examples.filter((sample) => sample.merchant !== row.merchant))(row.text),
  );
  context.diagnostic(JSON.stringify({ syntheticExamples: examples.length, baseline, trained }));
  assert.equal(baseline.misallocatedOere, 0);
  assert.ok(trained.misallocatedOere > 0);
});
