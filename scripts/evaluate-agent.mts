import { syntheticExamples } from './synthetic-merchants.mjs';
import { spendingMerchant } from '../packages/budget-core/src/live-budget/merchant.js';
import {
  classifyLabels,
  localClassifier,
  merchantLabel,
} from '../apps/backend/src/infrastructure/local-agent.js';

const baseline = syntheticExamples.map((row) =>
  spendingMerchant({ text: row.text, counterparty: row.merchant }),
);
const start = performance.now();
const { source, result } = await classifyLabels(
  syntheticExamples.filter((_, i) => !baseline[i]).map(merchantLabel),
  AbortSignal.timeout(40000),
  localClassifier,
);
if (source !== 'LOCAL_AGENT')
  throw new Error('Local inference unavailable. Check the Python environment and Ollama.');
const assisted = syntheticExamples.map(
  (row, i) => baseline[i] ?? result.get(merchantLabel(row)) ?? null,
);
function report(predictions: typeof baseline) {
  let correct = 0,
    review = 0,
    incorrectOere = 0;
  syntheticExamples.forEach((row, i) => {
    if (predictions[i] === null) review++;
    else if (predictions[i] === row.category) correct++;
    else incorrectOere += row.oere;
  });
  const classified = predictions.length - review;
  return {
    correct,
    incorrect: classified - correct,
    review,
    precision: classified ? correct / classified : null,
    incorrectOere,
  };
}
console.log(
  JSON.stringify(
    {
      syntheticExamples: syntheticExamples.length,
      baseline: report(baseline),
      assisted: report(assisted),
      elapsedMs: Math.round(performance.now() - start),
    },
    null,
    2,
  ),
);
