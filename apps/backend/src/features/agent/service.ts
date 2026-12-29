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

export async function proposeBudget(
  tools: Awaited<ReturnType<AccountService['planningTools']>>,
  ctx: Context,
): Promise<BudgetSuggestion> {
  ctx.step('Reviewing income and bills');
  const income = tools.income();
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
  const history = evidence.spendingHistory;
  const bills = evidence.suggestions.flatMap((b) =>
    b.confidence === 'RECURRING' && b.frequency && b.amountOere !== null && !isVariableCarCost(b)
      ? [{ amountOere: b.amountOere, frequency: b.frequency }]
      : [],
  );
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
        'Monthly bills exceed income. Review income and bills before allocating spending.',
    };
  const { split, ...allocation } = proposal;
  return {
    ...base,
    allocation,
    explanation:
      'Median spending across complete months, limited to income after recurring bills. The remainder goes to savings. Check missing or uncertain bills before saving.',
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
