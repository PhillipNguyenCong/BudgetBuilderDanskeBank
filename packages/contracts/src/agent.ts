import { z } from 'zod';
import { IdSchema, NonNegativeOereSchema } from './common.js';
import { BillSuggestionsSchema } from './bill-suggestions.js';
import { BudgetMonthSchema } from './spending.js';

export const BudgetRunSchema = z.strictObject({});
export const CategoryRunSchema = z.strictObject({
  transactionId: IdSchema,
  month: BudgetMonthSchema,
  expectedSnapshotVersion: z.string().regex(/^[a-f0-9]{64}$/),
});
export const AgentStepSchema = z.enum([
  'Reviewing income and bills',
  'Categorizing purchases',
  'Calculating budget',
]);
const source = z.enum(['LOCAL_AGENT', 'RULES', 'UNAVAILABLE']);
export const BudgetSuggestionSchema = z.strictObject({
  kind: z.literal('budget'),
  source,
  evidence: BillSuggestionsSchema,
  allocation: z
    .strictObject({
      incomeOere: NonNegativeOereSchema,
      fixedExpensesOere: NonNegativeOereSchema,
      groceriesOere: NonNegativeOereSchema,
      transportationOere: NonNegativeOereSchema.optional(),
      funOere: NonNegativeOereSchema,
      savingsOere: NonNegativeOereSchema,
    })
    .nullable(),
  explanation: z.string(),
});
export const CategorySuggestionSchema = z.strictObject({
  kind: z.literal('category'),
  source,
  budgetId: IdSchema,
  transactionId: IdSchema,
  snapshotVersion: z.string().regex(/^[a-f0-9]{64}$/),
  potId: IdSchema.nullable(),
});
const run = { threadId: IdSchema, runId: IdSchema };
export const AgentEventSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('RUN_STARTED'), ...run }),
  z.strictObject({ type: z.literal('STEP_STARTED'), stepName: AgentStepSchema }),
  z.strictObject({ type: z.literal('STEP_FINISHED'), stepName: AgentStepSchema }),
  z.strictObject({
    type: z.literal('STATE_SNAPSHOT'),
    snapshot: z.discriminatedUnion('kind', [BudgetSuggestionSchema, CategorySuggestionSchema]),
  }),
  z.strictObject({ type: z.literal('RUN_FINISHED'), ...run }),
  z.strictObject({ type: z.literal('RUN_ERROR'), message: z.string() }),
]);
export type AgentEvent = z.infer<typeof AgentEventSchema>;
export type AgentStep = z.infer<typeof AgentStepSchema>;
export type BudgetSuggestion = z.infer<typeof BudgetSuggestionSchema>;
export type CategorySuggestion = z.infer<typeof CategorySuggestionSchema>;
