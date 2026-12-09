import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { spendingMerchant } from '../packages/budget-core/src/live-budget/merchant.js';

import {
  categories,
  merchantKey,
  merchantPredictor,
  trainMerchantModel,
} from '../packages/budget-core/src/live-budget/merchant-model.js';

const train = (rows: Example[]) =>
  merchantPredictor(
    trainMerchantModel(rows, includeAmount, includeCharacterFeatures),
    knownMerchantsOnly,
  );

const ExampleSchema = z.strictObject({
  merchant: z.string().trim().min(1),
  text: z.string().trim().min(1),
  category: z.enum(['GROCERIES', 'FUN']),
  mcc: z
    .string()
    .regex(/^\d{4}$/)
    .optional(),
  oere: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});
type Example = z.infer<typeof ExampleSchema>;
const AnnotationSchema = ExampleSchema.extend({
  category: ExampleSchema.shape.category.nullable(),
});

type Category = Example['category'];

const syntheticExamples: Example[] = [
  { merchant: 'Netto', text: 'Netto Dagligvarer', category: 'GROCERIES', oere: 19000 },
  { merchant: 'Lidl', text: 'Lidl Dagligvarer', category: 'GROCERIES', oere: 11000 },
  { merchant: 'Test Market', text: 'Test Market Dagligvarer', category: 'GROCERIES', oere: 4200 },
  { merchant: 'Matas', text: 'Matas Butik', category: 'FUN', oere: 30000 },
  { merchant: 'IKEA', text: 'IKEA Butik', category: 'FUN', oere: 67000 },
  { merchant: 'Test Shop', text: 'Test Shop Butik', category: 'FUN', oere: 5500 },
  { merchant: 'Test Food Hall', text: 'Test Food Hall Butik', category: 'GROCERIES', oere: 9900 },
  { merchant: 'Føtex', text: 'Føtex Dagligvarer', category: 'GROCERIES', oere: 25000 },
  { merchant: 'Magasin', text: 'Magasin Butik', category: 'FUN', oere: 45000 },
  {
    merchant: 'Test Supermarket',
    text: 'Test Supermarket Dagligvarer',
    category: 'GROCERIES',
    oere: 8000,
  },
  {
    merchant: 'Test Department Store',
    text: 'Test Department Store Butik',
    category: 'FUN',
    oere: 12000,
  },
  { merchant: 'Rema 1000', text: 'Rema 1000 Dagligvarer', category: 'GROCERIES', oere: 15000 },
  { merchant: 'Bilka', text: 'Bilka Dagligvarer', category: 'GROCERIES', oere: 30000 },
  {
    merchant: 'Test Convenience Store',
    text: 'Test Convenience Store Dagligvarer',
    category: 'GROCERIES',
    oere: 6000,
  },
  {
    merchant: 'Test Electronics Store',
    text: 'Test Electronics Store Butik',
    category: 'FUN',
    oere: 20000,
  },
  { merchant: 'Proshop', text: 'Proshop Butik', category: 'FUN', oere: 40000 },
  {
    merchant: 'Test Clothing Store',
    text: 'Test Clothing Store Butik',
    category: 'FUN',
    oere: 25000,
  },
  { merchant: 'H&M', text: 'H&M Butik', category: 'FUN', oere: 35000 },
  { merchant: 'Test Bookstore', text: 'Test Bookstore Butik', category: 'FUN', oere: 15000 },
  { merchant: 'Bog & Idé', text: 'Bog & Idé Butik', category: 'FUN', oere: 22000 },
  { merchant: 'Bazar', text: 'Bazar Dagligvarer', category: 'GROCERIES', oere: 18000 },
  // Edge cases: specialty food/bakeries vs. cafes/cinemas/ambiguous descriptions
  {
    merchant: 'Lagkagehuset',
    text: 'Lagkagehuset Bageri Butik',
    category: 'GROCERIES',
    oere: 8500,
  },
  { merchant: 'Espresso House', text: 'Espresso House Cafe', category: 'FUN', oere: 6500 },
  { merchant: 'Nordisk Film Biografer', text: 'Nordisk Film Billet', category: 'FUN', oere: 28000 },
];

function evaluate(examples: Example[], predict: (example: Example) => Category | null) {
  const rows = examples.map((example) => ({ ...example, prediction: predict(example) }));
  const metrics = categories.map((category) => {
    const correct = rows.filter(
      (row) => row.prediction === category && row.category === category,
    ).length;
    const predicted = rows.filter((row) => row.prediction === category).length;
    const actual = rows.filter((row) => row.category === category).length;
    return {
      category,
      precision: predicted ? correct / predicted : null,
      recall: actual ? correct / actual : null,
    };
  });

  const confusion = {
    GROCERIES_as_FUN: rows.filter((r) => r.category === 'GROCERIES' && r.prediction === 'FUN')
      .length,
    FUN_as_GROCERIES: rows.filter((r) => r.category === 'FUN' && r.prediction === 'GROCERIES')
      .length,
  };

  return {
    metrics,
    confusion,
    reviewedCount: rows.filter((row) => row.prediction === null).length,
    reviewedOere: rows.reduce((sum, row) => sum + (row.prediction === null ? row.oere : 0), 0),
    reviewRate: rows.filter((row) => row.prediction === null).length / rows.length,
    misallocatedCount: rows.filter((row) => row.prediction && row.prediction !== row.category)
      .length,
    misallocatedOere: rows.reduce(
      (sum, row) => sum + (row.prediction && row.prediction !== row.category ? row.oere : 0),
      0,
    ),
  };
}

function groupByMerchant(examples: Example[]): { key: string; rows: Example[] }[] {
  const groups = new Map<string, Example[]>();
  for (const example of examples) {
    const key = merchantKey(example.merchant);
    if (!key) throw new Error('Merchant identifiers must contain letters or numbers.');
    const group = groups.get(key) ?? [];
    group.push(example);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, rows]) => ({ key, rows }));
}

function* trainingSubsets(
  totalItems: number,
  size: number,
  start = 0,
  selected: number[] = [],
): Generator<number[]> {
  if (selected.length === size) {
    yield selected;
    return;
  }
  const remaining = size - selected.length;
  for (let index = start; index <= totalItems - remaining; index++) {
    yield* trainingSubsets(totalItems, size, index + 1, [...selected, index]);
  }
}

// Deterministic Fisher-Yates sampling fallback when combinations exceed maxSubsets
function seededSubsets(totalItems: number, size: number, maxSubsets: number): number[][] {
  let state = 0x9e3779b9;
  const nextRand = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };

  const seen = new Set<string>();
  const results: number[][] = [];
  const indices = Array.from({ length: totalItems }, (_, i) => i);
  let attempts = 0;

  while (results.length < maxSubsets && attempts < maxSubsets * 10) {
    attempts++;
    const copy = [...indices];
    for (let i = 0; i < size; i++) {
      const j = i + Math.floor(nextRand() * (totalItems - i));
      [copy[i], copy[j]] = [copy[j]!, copy[i]!];
    }
    const subset = copy.slice(0, size).sort((a, b) => a - b);
    const sig = subset.join(',');
    if (!seen.has(sig)) {
      seen.add(sig);
      results.push(subset);
    }
  }
  return results;
}

function combinationCount(n: number, k: number): number {
  if (k > n) return 0;
  if (k === 0 || k === n) return 1;
  const m = Math.min(k, n - k);
  let result = 1;
  for (let i = 1; i <= m; i++) {
    result = (result * (n - m + i)) / i;
    if (result > Number.MAX_SAFE_INTEGER) return Number.MAX_SAFE_INTEGER;
  }
  return Math.round(result);
}

function computeLearningCurve(examples: Example[], maxSubsetsPerStep = 1500) {
  const merchantGroups = groupByMerchant(examples);
  const maxTrainingGroups = Math.min(8, merchantGroups.length - 1);
  if (maxTrainingGroups < 2) {
    throw new Error('Need at least 3 distinct merchant groups to compute a learning curve.');
  }

  return Array.from({ length: maxTrainingGroups - 1 }, (_, index) => {
    const trainingMerchants = index + 2;
    const totalCombinations = combinationCount(merchantGroups.length, trainingMerchants);
    const subsets: Iterable<number[]> =
      totalCombinations <= maxSubsetsPerStep
        ? trainingSubsets(merchantGroups.length, trainingMerchants)
        : seededSubsets(merchantGroups.length, trainingMerchants, maxSubsetsPerStep);

    const folds = merchantGroups.map(() => ({ correct: 0, incorrect: 0, review: 0 }));

    for (const subset of subsets) {
      const trainRows = subset.flatMap((groupIdx) => merchantGroups[groupIdx]!.rows);
      if (!categories.every((category) => trainRows.some((row) => row.category === category))) {
        continue;
      }
      const predict = train(trainRows);
      const subsetSet = new Set(subset);

      for (const [groupIndex, heldOutGroup] of merchantGroups.entries()) {
        if (subsetSet.has(groupIndex)) continue;
        const fold = folds[groupIndex]!;
        for (const heldOut of heldOutGroup.rows) {
          const prediction = predict(heldOut);
          if (prediction === null) fold.review++;
          else if (prediction === heldOut.category) fold.correct++;
          else fold.incorrect++;
        }
      }
    }

    let evaluations = 0;
    let correctRate = 0;
    let incorrectRate = 0;
    let reviewRate = 0;
    for (const fold of folds) {
      const foldEvaluations = fold.correct + fold.incorrect + fold.review;
      if (foldEvaluations === 0) {
        throw new Error('Each held-out merchant group needs a valid training subset.');
      }
      evaluations += foldEvaluations;
      correctRate += fold.correct / foldEvaluations;
      incorrectRate += fold.incorrect / foldEvaluations;
      reviewRate += fold.review / foldEvaluations;
    }

    return {
      trainingMerchants,
      sampled: totalCombinations > maxSubsetsPerStep,
      evaluations,
      correctRate: correctRate / folds.length,
      incorrectRate: incorrectRate / folds.length,
      reviewRate: reviewRate / folds.length,
    };
  });
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    'learning-curve': { type: 'boolean' },
    'without-amount': { type: 'boolean' },
    'character-features': { type: 'boolean' },
    'known-merchants-only': { type: 'boolean' },
    'export-model': { type: 'string' },
    holdout: { type: 'string' },
    'inspect-dataset': { type: 'boolean' },
  },
});
const curve = values['learning-curve'];
const includeAmount = !values['without-amount'];
const includeCharacterFeatures = values['character-features'] === true;
const knownMerchantsOnly = values['known-merchants-only'] === true;
const exportPath = values['export-model'];
const holdoutPath = values.holdout;
const [datasetPath] = positionals;
const inspectDataset = values['inspect-dataset'];

function loadExamples(path: string) {
  try {
    const rows = z.array(AnnotationSchema).parse(JSON.parse(readFileSync(path, 'utf8')));
    const examples = rows.filter((row): row is Example => row.category !== null);
    return { examples, unlabelled: rows.length - examples.length };
  } catch {
    throw new Error('Dataset must be a readable JSON array with Groceries, Fun or null labels.');
  }
}

const baseline = (row: Example) => spendingMerchant({ text: row.text, counterparty: row.merchant });

function compare(rows: Example[], predict: (row: Example) => Category | null) {
  return {
    lookup: evaluate(rows, baseline),
    candidate: evaluate(rows, predict),
    hybrid: evaluate(rows, (row) => baseline(row) ?? predict(row)),
  };
}

function checkTotals(examples: Example[]) {
  if (
    examples.reduce((total, example) => total + BigInt(example.oere), 0n) >
    BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error('The combined amounts exceed the safe reporting range.');
  }
}

function evaluateKnownVariants(
  examples: Example[],
  merchantGroups: ReturnType<typeof groupByMerchant>,
) {
  const descriptionKey = (row: Example) => merchantKey(row.text);
  const variants = new Map<Example, Category | null>();
  for (const { key, rows } of merchantGroups) {
    const descriptions = new Set(rows.map(descriptionKey));
    if (descriptions.size < 2) continue;
    for (const description of descriptions) {
      const remaining = examples.filter(
        (row) => merchantKey(row.merchant) !== key || descriptionKey(row) !== description,
      );
      const predict = train(remaining);
      for (const row of rows.filter((item) => descriptionKey(item) === description))
        variants.set(row, predict(row));
    }
  }
  if (!variants.size) return null;
  return {
    examples: variants.size,
    ...compare([...variants.keys()], (row) => variants.get(row) ?? null),
  };
}

function fingerprint(examples: Example[]) {
  return createHash('sha256').update(JSON.stringify(examples)).digest('hex');
}

function main() {
  if (
    positionals.length > 1 ||
    (curve && (exportPath || holdoutPath || knownMerchantsOnly)) ||
    (holdoutPath && (!datasetPath || knownMerchantsOnly))
  )
    throw new Error(
      'Use one training dataset. Independent merchant holdout and learning curves require the unrestricted evaluation mode.',
    );
  if (inspectDataset && (curve || exportPath || holdoutPath || knownMerchantsOnly))
    throw new Error('Run --inspect-dataset separately from evaluation and export.');
  const { examples, unlabelled } = datasetPath
    ? loadExamples(datasetPath)
    : { examples: syntheticExamples, unlabelled: 0 };

  const merchantGroups = groupByMerchant(examples);

  const labelledByCategory = categories.map((category) => ({
    category,
    examples: examples.filter((row) => row.category === category).length,
    merchants: merchantGroups.filter((group) => group.rows.some((row) => row.category === category))
      .length,
  }));
  const ready = labelledByCategory.every(({ merchants }) => merchants >= 2);
  if (inspectDataset) {
    console.log(
      JSON.stringify(
        { labelled: examples.length, unlabelled, labelledByCategory, readyForEvaluation: ready },
        null,
        2,
      ),
    );
    return;
  }
  if (!ready)
    throw new Error(
      `Provide at least two labelled merchant groups for each category. Found ${examples.length} labelled and ${unlabelled} unlabelled purchases.`,
    );

  checkTotals(examples);

  if (curve) {
    console.log(
      JSON.stringify(
        {
          modelVersion: 'merchant-text-amount-nb-v2',
          includeAmount,
          includeCharacterFeatures,
          dataset: datasetPath ? 'local-labelled' : 'synthetic',
          datasetSha256: fingerprint(examples),
          unlabelled,
          distinctHeldOutMerchants: merchantGroups.length,
          learningCurve: computeLearningCurve(examples),
        },
        null,
        2,
      ),
    );
    return;
  }

  let evaluation = examples;
  let holdoutUnlabelled = 0;
  let predict: (row: Example) => Category | null;
  if (holdoutPath) {
    ({ examples: evaluation, unlabelled: holdoutUnlabelled } = loadExamples(holdoutPath));
    checkTotals(evaluation);
    const trainingKeys = new Set(merchantGroups.map(({ key }) => key));
    const holdout = groupByMerchant(evaluation);
    if (holdout.some(({ key }) => trainingKeys.has(key)))
      throw new Error('Training and holdout files must use different merchants.');
    if (categories.some((category) => !evaluation.some((row) => row.category === category)))
      throw new Error('The holdout file must include both Groceries and Fun purchases.');
    predict = train(examples);
  } else {
    const models = new Map(
      merchantGroups.map(
        ({ key }) =>
          [key, train(examples.filter((row) => merchantKey(row.merchant) !== key))] as const,
      ),
    );
    predict = (row) => models.get(merchantKey(row.merchant))!(row);
  }
  const { lookup, candidate, hybrid } = compare(evaluation, predict);
  const variants = holdoutPath ? null : evaluateKnownVariants(examples, merchantGroups);
  const gate = knownMerchantsOnly ? variants : { lookup, hybrid };
  const improved =
    !!gate &&
    gate.hybrid.reviewRate < gate.lookup.reviewRate &&
    gate.hybrid.misallocatedOere <= gate.lookup.misallocatedOere &&
    gate.hybrid.metrics.every(
      (metric, index) => (metric.precision ?? 0) >= (gate.lookup.metrics[index]?.precision ?? 0),
    );
  if (exportPath) {
    // Exclusive create protects both datasets and previously exported releases from overwrite.
    writeFileSync(
      exportPath,
      JSON.stringify({
        model: trainMerchantModel(examples, includeAmount, includeCharacterFeatures),
        datasetSha256: fingerprint(examples),
        improved,
        ...(knownMerchantsOnly ? { scope: 'known-merchants' } : {}),
        ...(holdoutPath ? { holdoutSha256: fingerprint(evaluation) } : {}),
      }),
      { flag: 'wx', mode: 0o600 },
    );
  }

  console.log(
    JSON.stringify(
      {
        modelVersion: 'merchant-text-amount-nb-v2',
        dataset: datasetPath ? 'local-labelled' : 'synthetic',
        datasetSha256: fingerprint(examples),
        includeAmount,
        includeCharacterFeatures,
        scope: knownMerchantsOnly ? 'known-merchants' : 'all-merchants',
        examples: examples.length,
        unlabelled,
        examplesWithMcc: examples.filter((row) => row.mcc).length,
        merchants: merchantGroups.length,
        split: holdoutPath ? 'independent-merchant-holdout' : 'leave-one-merchant-group-out',
        ...(holdoutPath
          ? {
              holdout: {
                examples: evaluation.length,
                unlabelled: holdoutUnlabelled,
                merchants: groupByMerchant(evaluation).length,
                sha256: fingerprint(evaluation),
              },
            }
          : { knownMerchantVariants: variants }),
        lookup,
        candidate,
        hybrid,
        improved,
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
