import { allocateAccountDraft } from '@budget-builder/budget-core';
import {
  BudgetPlanSchema,
  type BudgetPreference,
  type DraftEstimates,
  type BudgetPlan,
} from '@budget-builder/contracts';
import type { Classifier } from '../../infrastructure/local-agent.js';
import { AppError } from '../../shared/errors.js';
import type { AccountService } from '../accounts/service.js';
import { analyzeBudget, confirmedBills } from '../agent/service.js';

export async function generateBudgetDraft(
  accounts: AccountService,
  ownerId: string,
  accountId: string,
  signal: AbortSignal,
  classifier?: Classifier,
  preference?: BudgetPreference,
  estimates: DraftEstimates = {},
) {
  const tools = await accounts.planningTools(ownerId, accountId);
  const { income, sources, evidence } = await analyzeBudget(tools, {
    signal,
    classifier,
    step: () => {},
  });
  if (!income || !sources)
    throw new AppError(422, 'NO_RELIABLE_INCOME', 'Enter your income to build a budget manually.');

  const bills = confirmedBills(evidence);
  const history = evidence.spendingHistory;
  const usableHistory =
    history &&
    !history.requiresReview &&
    (history.groceriesOere || history.transportationOere || history.funOere);
  const extra = estimates.extraIncomeOere ?? 0;
  const amounts = allocateAccountDraft(
    income,
    bills,
    usableHistory ? history : undefined,
    preference,
    estimates,
  );
  if ('error' in amounts)
    throw new AppError(422, amounts.error, 'Review the monthly income and essential expenses.');
  const spending = (
    id: string,
    name: string,
    purpose: 'GROCERIES' | 'TRANSPORTATION' | 'FUN',
    color: 'LAVENDER' | 'SKY' | 'MINT',
    amountOere: number,
  ): BudgetPlan['pots'][number] => ({
    id,
    name,
    purpose,
    color,
    type: 'SPENDING',
    rows: [{ id: id + '-row', label: 'Monthly ' + name.toLowerCase(), amountOere }],
    rollover: { enabled: false, destination: null, targetPotId: null },
  });
  const plan = BudgetPlanSchema.parse({
    name: tools.accountName.trim().slice(0, 100) || 'My budget',
    autoBudgetBasis: usableHistory && history.completeMonths > 1 ? 'HISTORY' : 'PROVISIONAL',
    income: {
      id: 'income',
      name: 'Income',
      color: 'OCEAN',
      rows: [
        ...(sources.salaryOere
          ? [{ id: 'salary', label: 'Take-home salary', amountOere: sources.salaryOere }]
          : []),
        ...(sources.suOere ? [{ id: 'su', label: 'SU grant', amountOere: sources.suOere }] : []),
        ...(extra ? [{ id: 'extra-pay', label: 'Confirmed extra pay', amountOere: extra }] : []),
      ],
    },
    pots: [
      {
        id: 'fixed',
        name: 'Fixed expenses',
        type: 'FIXED_EXPENSE',
        color: 'SAND',
        rows: bills.map((bill, index) => ({
          id: 'bill-' + index,
          label: bill.label,
          amountOere: bill.amountOere,
          frequency: bill.frequency,
          source: bill.source,
          match: bill.match,
          ...(bill.subtype ? { subtype: bill.subtype } : {}),
          suggestionConfidence: bill.confidence,
        })),
      },
      spending('groceries', 'Groceries', 'GROCERIES', 'LAVENDER', amounts.groceriesOere),
      spending(
        'transportation',
        'Transportation',
        'TRANSPORTATION',
        'MINT',
        amounts.transportationOere ?? 0,
      ),
      spending('spending', 'Fun', 'FUN', 'SKY', amounts.funOere),
      {
        id: 'savings',
        name: 'Savings',
        type: 'SAVINGS',
        color: 'MINT',
        rows: [{ id: 'savings-row', label: 'Monthly saving', amountOere: amounts.savingsOere }],
      },
    ],
  });
  signal.throwIfAborted();
  return plan;
}
