import { z } from 'zod';
import {
  IdSchema,
  NameSchema,
  NonNegativeOereSchema,
  OereSchema,
  SourceSchema,
  TimestampSchema,
} from './common.js';
export const ColorSchema = z.enum(['OCEAN', 'SKY', 'MINT', 'LAVENDER', 'SAND', 'ROSE']);
export const BudgetRowSchema = z.strictObject({
  id: IdSchema,
  label: NameSchema,
  amountOere: NonNegativeOereSchema,
  source: SourceSchema.optional(),
  originalSuggestion: z
    .strictObject({ label: NameSchema, amountOere: NonNegativeOereSchema })
    .optional(),
  adjustedByUser: z.boolean().optional(),
});
export const BillFrequencySchema = z.enum([
  'MONTHLY',
  'QUARTERLY',
  'HALF_YEARLY',
  'YEARLY',
  'EVERY_TWO_YEARS',
]);
export type BillFrequency = z.infer<typeof BillFrequencySchema>;
export const BillMatchSchema = z.strictObject({
  merchantKeys: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
});
export const CarExpenseKindSchema = z.enum([
  'VEHICLE_TAX',
  'INSURANCE',
  'FUEL',
  'MAINTENANCE',
  'TYRES',
  'INSPECTION',
]);
export type CarExpenseKind = z.infer<typeof CarExpenseKindSchema>;
export const CarExpenseSchema = z.strictObject({
  kind: CarExpenseKindSchema,
  basis: z.enum(['PAYMENT', 'MONTHLY_RESERVE']),
});
export const BillSubtypeSchema = z.enum([
  'INSURANCE',
  'SUBSCRIPTION',
  'RENT',
  'UTILITIES',
  'TELECOM',
  'OTHER_FIXED',
]);
export type BillSubtype = z.infer<typeof BillSubtypeSchema>;
export const FixedExpenseRowSchema = BudgetRowSchema.extend({
  subtype: BillSubtypeSchema.optional(),
  carExpense: CarExpenseSchema.optional(),
  suggestionConfidence: z.enum(['RECURRING', 'POSSIBLE']).optional(),
  match: BillMatchSchema.optional(),
  frequency: BillFrequencySchema.optional(),
  originalSuggestion: z
    .strictObject({
      label: NameSchema,
      amountOere: NonNegativeOereSchema.nullable(),
      frequency: BillFrequencySchema.nullable().optional(),
    })
    .optional(),
}).refine(
  (row) =>
    row.carExpense?.basis !== 'MONTHLY_RESERVE' || !row.frequency || row.frequency === 'MONTHLY',
  {
    message: 'A monthly car reserve must use Monthly frequency',
    path: ['frequency'],
  },
);
const widget = {
  id: IdSchema,
  name: NameSchema,
  color: ColorSchema,
  rows: z.array(BudgetRowSchema).max(1000),
};
export const IncomeSchema = z.strictObject(widget);
export const RolloverSchema = z.strictObject({
  enabled: z.boolean(),
  destination: z.enum(['TO_SAVINGS', 'TO_NEXT_MONTH']).nullable(),
  targetPotId: IdSchema.nullable(),
});
export const PotSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...widget,
    type: z.literal('SPENDING'),
    purpose: z.enum(['GROCERIES', 'TRANSPORTATION', 'FUN']).optional(),
    rollover: RolloverSchema,
  }),
  z.strictObject({
    ...widget,
    type: z.literal('FIXED_EXPENSE'),
    rows: z.array(FixedExpenseRowSchema).max(1000),
  }),
  z.strictObject({ ...widget, type: z.literal('SAVINGS') }),
]);
export const BudgetPlanSchema = z
  .strictObject({
    name: NameSchema,
    autoBudgetBasis: z.enum(['HISTORY', 'PROVISIONAL']).optional(),
    income: IncomeSchema,
    pots: z.array(PotSchema).min(1).max(100),
  })
  .superRefine((plan, ctx) => {
    const ids = new Set<string>();
    const purposes = new Set<string>();
    const check = (id: string, path: (string | number)[]) => {
      if (ids.has(id))
        ctx.addIssue({ code: 'custom', path, message: 'IDs must be unique within a budget' });
      ids.add(id);
    };
    check(plan.income.id, ['income', 'id']);
    plan.income.rows.forEach((r, i) => check(r.id, ['income', 'rows', i, 'id']));
    plan.pots.forEach((p, i) => {
      check(p.id, ['pots', i, 'id']);
      p.rows.forEach((r, j) => check(r.id, ['pots', i, 'rows', j, 'id']));
      if (p.type !== 'SPENDING') return;
      if (p.purpose) {
        if (purposes.has(p.purpose))
          ctx.addIssue({
            code: 'custom',
            path: ['pots', i, 'purpose'],
            message: 'Each spending purpose may appear at most once in a budget',
          });
        purposes.add(p.purpose);
      }
      const r = p.rollover,
        path = ['pots', i, 'rollover'];
      if (r.enabled && !r.destination)
        ctx.addIssue({ code: 'custom', path, message: 'Enabled rollover needs a destination' });
      if (
        r.destination === 'TO_SAVINGS' &&
        !plan.pots.some((t) => t.id === r.targetPotId && t.type === 'SAVINGS')
      )
        ctx.addIssue({
          code: 'custom',
          path,
          message: 'Savings target must be a Savings pot in this budget',
        });
      if (r.destination !== 'TO_SAVINGS' && r.targetPotId !== null)
        ctx.addIssue({
          code: 'custom',
          path,
          message: 'Target is only valid for savings rollover',
        });
    });
  });
export type BudgetPlan = z.infer<typeof BudgetPlanSchema>;
export const CreateBudgetSchema = z.strictObject({ accountId: IdSchema, plan: BudgetPlanSchema });
const preferenceSchema = z.enum(['Saving', 'Balanced', 'Spending']);
export type BudgetPreference = z.infer<typeof preferenceSchema>;
export const DraftEstimatesSchema = z.strictObject({
  groceriesOere: NonNegativeOereSchema.optional(),
  transportationOere: NonNegativeOereSchema.optional(),
  extraIncomeOere: NonNegativeOereSchema.optional(),
});
export type DraftEstimates = z.infer<typeof DraftEstimatesSchema>;
export const AutoBudgetDraftSchema = z.strictObject({
  accountId: IdSchema,
  preference: preferenceSchema.optional(),
  estimates: DraftEstimatesSchema.optional(),
});
export const UpdateBudgetSchema = z.strictObject({
  expectedRevision: z.number().int().positive(),
  plan: BudgetPlanSchema,
});
export const BudgetTotalsSchema = z.strictObject({
  incomeOere: NonNegativeOereSchema,
  allocatedOere: NonNegativeOereSchema,
  unallocatedOere: OereSchema,
  pots: z.array(z.strictObject({ id: IdSchema, allocationOere: NonNegativeOereSchema })),
});
export type BudgetTotals = z.infer<typeof BudgetTotalsSchema>;
export const BudgetSchema = z.strictObject({
  id: IdSchema,
  accountId: IdSchema,
  revision: z.number().int().positive(),
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  plan: BudgetPlanSchema,
  totals: BudgetTotalsSchema,
});
export type Budget = z.infer<typeof BudgetSchema>;
export const BudgetListSchema = z.strictObject({ items: z.array(BudgetSchema) });
