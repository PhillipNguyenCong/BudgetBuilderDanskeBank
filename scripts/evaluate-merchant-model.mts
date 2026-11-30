import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { spendingMerchant } from '../packages/budget-core/src/live-budget/merchant.js';

const ExampleSchema = z.strictObject({
  merchant: z.string().trim().min(1),
  text: z.string().trim().min(1),
  category: z.enum(['GROCERIES', 'FUN']),
  oere: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});
type Example = z.infer<typeof ExampleSchema>;

const syntheticExamples: Example[] = [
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

function evaluate(examples: Example[], predict: (example: Example) => Category | null) {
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
    reviewedOere: rows.reduce((sum, row) => sum + (row.prediction === null ? row.oere : 0), 0),
    reviewRate: rows.filter((row) => row.prediction === null).length / rows.length,
    misallocatedOere: rows.reduce(
      (sum, row) => sum + (row.prediction && row.prediction !== row.category ? row.oere : 0),
      0,
    ),
  };
}

const merchantKey = (merchant: string) =>
  merchant
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
const datasetPath = process.argv[2];
function loadExamples() {
  if (!datasetPath) return syntheticExamples;
  try {
    return z.array(ExampleSchema).parse(JSON.parse(readFileSync(datasetPath, 'utf8')));
  } catch {
    throw new Error('Dataset must be a readable JSON array of labelled purchase examples.');
  }
}
function main() {
  const examples = loadExamples();
  const groups = new Map<string, Example[]>();
  for (const example of examples) {
    const key = merchantKey(example.merchant);
    if (!key) throw new Error('Merchant identifiers must contain letters or numbers.');
    const group = groups.get(key) ?? [];
    group.push(example);
    groups.set(key, group);
  }
  if (
    categories.some(
      (category) =>
        [...groups.values()].filter((group) => group.some((row) => row.category === category))
          .length < 2,
    )
  )
    throw new Error('Provide at least two distinct merchant groups for each category.');
  if (
    examples.reduce((total, example) => total + BigInt(example.oere), 0n) >
    BigInt(Number.MAX_SAFE_INTEGER)
  )
    throw new Error('The combined amounts exceed the safe reporting range.');

  const models = new Map(
    [...groups.keys()].map(
      (key) => [key, train(examples.filter((row) => merchantKey(row.merchant) !== key))] as const,
    ),
  );
  const baseline = (row: Example) =>
    spendingMerchant({ text: row.text, counterparty: row.merchant });
  const model = (row: Example) => models.get(merchantKey(row.merchant))!(row.text);
  const lookup = evaluate(examples, baseline);
  const candidate = evaluate(examples, model);
  const hybrid = evaluate(examples, (row) => baseline(row) ?? model(row));
  console.log(
    JSON.stringify(
      {
        modelVersion: 'merchant-token-frequency-v1',
        dataset: datasetPath ? 'local-labelled' : 'synthetic',
        datasetSha256: createHash('sha256').update(JSON.stringify(examples)).digest('hex'),
        examples: examples.length,
        merchants: groups.size,
        split: 'leave-one-merchant-group-out',
        lookup,
        candidate,
        hybrid,
      },
      null,
      2,
    ),
  );
}

try {
  main();
} catch (reason) {
  console.error(reason instanceof Error ? reason.message : 'Evaluation failed.');
  process.exitCode = 1;
}
