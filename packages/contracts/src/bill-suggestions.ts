import { z } from 'zod';
import { BillFrequencySchema, BillMatchSchema } from './budgets.js';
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
  amountOere: NonNegativeOereSchema.nullable(),
  frequency: BillFrequencySchema.nullable(),
  confidence: z.enum(['RECURRING', 'POSSIBLE']),
  match: BillMatchSchema,
  source: SourceSchema,
});
export type BillSuggestion = z.infer<typeof BillSuggestionSchema>;
export const BillSuggestionsSchema = z.strictObject({
  accountId: IdSchema,
  snapshotDate: DateSchema,
  quality: QualitySchema,
  suggestions: z.array(BillSuggestionSchema).max(100),
  notes: z.array(z.string()),
  spendingHistory: z
    .strictObject({
      from: DateSchema,
      to: DateSchema,
      completeMonths: z.number().int().min(2).max(12),
      groceriesOere: NonNegativeOereSchema,
      funOere: NonNegativeOereSchema,
      excludedOere: NonNegativeOereSchema,
      reviewCount: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
});
export type BillSuggestions = z.infer<typeof BillSuggestionsSchema>;
