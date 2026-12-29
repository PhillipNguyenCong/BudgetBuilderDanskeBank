import { z } from 'zod';
import { BillFrequencySchema, BillMatchSchema, BillSubtypeSchema } from './budgets.js';
import {
  DateSchema,
  IdSchema,
  NameSchema,
  NonNegativeOereSchema,
  QualitySchema,
  SourceSchema,
} from './common.js';
export const BillSuggestionSchema = z.strictObject({
  id: IdSchema,
  label: NameSchema,
  subtype: BillSubtypeSchema.optional(),
  amountOere: NonNegativeOereSchema.nullable(),
  frequency: BillFrequencySchema.nullable(),
  confidence: z.enum(['RECURRING', 'POSSIBLE']),
  match: BillMatchSchema,
  source: SourceSchema,
});
export type BillSuggestion = z.infer<typeof BillSuggestionSchema>;
const historyReviewSchema = z.strictObject({
  id: IdSchema,
  label: z.string(),
  amountOere: NonNegativeOereSchema.nullable(),
  category: z.enum(['GROCERIES', 'TRANSPORTATION', 'FUN', 'FIXED_EXPENSE']).optional(),
  reason: z.string(),
});
const historyMonthSchema = z.strictObject({
  from: DateSchema,
  to: DateSchema,
  complete: z.boolean(),
  groceriesOere: NonNegativeOereSchema,
  transportationOere: NonNegativeOereSchema.optional(),
  funOere: NonNegativeOereSchema,
  fixedExpensesOere: NonNegativeOereSchema,
  review: z.array(historyReviewSchema),
});
export type HistoryMonth = z.infer<typeof historyMonthSchema>;
export const BillSuggestionsSchema = z.strictObject({
  accountId: IdSchema,
  snapshotDate: DateSchema,
  quality: QualitySchema,
  suggestions: z.array(BillSuggestionSchema).max(100),
  notes: z.array(z.string()),
  observedMonths: z.array(historyMonthSchema).max(13).optional(),
  undatedReview: z.array(historyReviewSchema).optional(),
  spendingHistory: z
    .strictObject({
      from: DateSchema,
      to: DateSchema,
      completeMonths: z.number().int().min(1).max(12),
      groceriesOere: NonNegativeOereSchema,
      transportationOere: NonNegativeOereSchema.optional(),
      funOere: NonNegativeOereSchema,
      excludedOere: NonNegativeOereSchema,
      requiresReview: z.literal(true).optional(),
      reviewCount: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
});
export type BillSuggestions = z.infer<typeof BillSuggestionsSchema>;
