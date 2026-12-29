import { allocateFromSpendingHistory, isVariableCarCost } from '@budget-builder/budget-core';
import type { AgentStep, BudgetSuggestion, CategorySuggestion } from '@budget-builder/contracts';
import type { AccountService } from '../accounts/service.js';
import type { SpendingService } from '../spending/service.js';
import {
  classifyLabels,
  merchantLabel,
  type Classifier,
} from '../../infrastructure/local-agent.js';

type Context = {
  signal: AbortSignal;
  step: (name: AgentStep) => void;
  classifier?: Classifier | undefined;
};

export async function analyzeBudget(
  tools: Awaited<ReturnType<AccountService['planningTools']>>,
  ctx: Context,
) {
  ctx.step('Reviewing income and bills');
  const sources = tools.income();
  const income = sources?.amountOere;
  const labels: string[] = [];
  // Collect only requests which survived reconciliation, bill matching and retailer rules.
  const baseline = tools.analyze((features) => {
    labels.push(merchantLabel(features));
    return null;
  });
  ctx.step('Categorizing purchases');
  const { source, result } = await classifyLabels(labels, ctx.signal, ctx.classifier);
  ctx.step('Calculating budget');
  const evidence = result.size
    ? tools.analyze((features) => result.get(merchantLabel(features)) ?? null)
    : baseline;
  return { income, sources, source, evidence };
}

export function confirmedBills(evidence: BudgetSuggestion['evidence']) {
  return evidence.suggestions.flatMap((bill) =>
    bill.confidence === 'RECURRING' &&
    bill.frequency &&
    bill.amountOere !== null &&
    !isVariableCarCost(bill)
      ? [{ ...bill, amountOere: bill.amountOere, frequency: bill.frequency }]
      : [],
  );
}

export async function proposeBudget(
  tools: Awaited<ReturnType<AccountService['planningTools']>>,
  ctx: Context,
): Promise<BudgetSuggestion> {
  const { income, source, evidence } = await analyzeBudget(tools, ctx);
  const history = evidence.spendingHistory;
  const bills = confirmedBills(evidence);
  const base = { kind: 'budget' as const, source, evidence, allocation: null };
  if (!income)
    return {
      ...base,
      explanation: 'No reliable salary found. Enter your income to build a budget.',
    };
  if (
    !history ||
    history.requiresReview ||
    (!history.groceriesOere && !history.transportationOere && !history.funOere)
  )
    return {
      ...base,
      explanation:
        'Not enough categorized spending in complete months. Review your bills or fill in the amounts manually.',
    };
  const proposal = allocateFromSpendingHistory(income, bills, history);
  if (!('split' in proposal))
    return {
      ...base,
      explanation:
        'Monthly essentials exceed income. Review income and bills before allocating spending.',
    };
  const { split, ...allocation } = proposal;
  return {
    ...base,
    allocation,
    explanation:
      'Balanced splits unused essentials allowance equally between Fun and Savings. Higher essential costs reduce the savings target. Check missing or uncertain bills before saving.',
  };
}

export async function suggestCategory(
  budgetId: string,
  snapshotVersion: string,
  purchase: Awaited<ReturnType<SpendingService['reviewPurchase']>>,
  ctx: Context,
): Promise<CategorySuggestion> {
  ctx.step('Categorizing purchases');
  const { transaction: tx } = purchase.item;
  const label = merchantLabel({ merchant: tx.counterparty ?? '', text: tx.text });
  const { source, result } = await classifyLabels(
    tx.status === 'BOOKED' && tx.amountOere !== null ? [label] : [],
    ctx.signal,
    ctx.classifier,
  );
  const purpose = result.get(label);
  const pot = purpose
    ? purchase.plan.pots.find((p) => p.type === 'SPENDING' && p.purpose === purpose)
    : undefined;
  return {
    kind: 'category',
    budgetId,
    snapshotVersion,
    transactionId: tx.id,
    source,
    potId: pot?.id ?? null,
  };
}
