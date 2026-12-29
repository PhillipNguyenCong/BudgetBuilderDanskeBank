import {
  AutoBudgetDraftSchema,
  BudgetListSchema,
  BudgetPlanSchema,
  BudgetSchema,
  CreateBudgetSchema,
  UpdateBudgetSchema,
  type BudgetPreference,
  type DraftEstimates,
  type BudgetPlan,
} from '@budget-builder/contracts';
import { requestJson } from '../../../lib/api';

export async function listBudgets(signal?: AbortSignal) {
  return (await requestJson('/api/v1/budgets', BudgetListSchema, signal)).items;
}
export async function createBudget(accountId: string, plan: BudgetPlan, signal?: AbortSignal) {
  const body = CreateBudgetSchema.parse({ accountId, plan });
  return requestJson('/api/v1/budgets', BudgetSchema, signal, undefined, { method: 'POST', body });
}

export function deleteBudget(id: string) {
  return requestJson(
    `/api/v1/budgets/${encodeURIComponent(id)}`,
    {
      parse(value) {
        if (value !== undefined) throw new Error('Expected an empty deletion response.');
      },
    },
    undefined,
    undefined,
    { method: 'DELETE' },
  );
}

export async function getBudget(id: string, signal?: AbortSignal) {
  return requestJson(`/api/v1/budgets/${encodeURIComponent(id)}`, BudgetSchema, signal);
}

export async function updateBudget(
  id: string,
  expectedRevision: number,
  plan: BudgetPlan,
  signal?: AbortSignal,
) {
  const body = UpdateBudgetSchema.parse({ expectedRevision, plan });
  return requestJson(`/api/v1/budgets/${encodeURIComponent(id)}`, BudgetSchema, signal, undefined, {
    method: 'PUT',
    body,
  });
}

export function generateBudgetDraft(
  accountId: string,
  signal?: AbortSignal,
  preference?: BudgetPreference,
  estimates?: DraftEstimates,
) {
  return requestJson('/api/v1/budgets/auto-draft', BudgetPlanSchema, signal, undefined, {
    method: 'POST',
    body: AutoBudgetDraftSchema.parse({ accountId, preference, estimates }),
    timeoutMs: 45000,
    readOnly: true,
  });
}
