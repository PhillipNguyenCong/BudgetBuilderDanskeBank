import type { BillSubtype, Transaction } from '@budget-builder/contracts';
import { z } from 'zod';
import { BillSubtypeSchema } from '@budget-builder/contracts';

type Booking = Pick<Transaction, 'text' | 'counterparty' | 'date' | 'amountOere'>;
export type BillSequence = { bookings: Booking[]; label: BillSubtype | 'PURCHASE' };
const modelSchema = z.strictObject({
  version: z.literal('bill-sequences-v1'),
  examples: z
    .array(
      z.strictObject({
        label: z.union([BillSubtypeSchema, z.literal('PURCHASE')]),
        features: z.array(z.string()),
      }),
    )
    .min(1),
});
function features(bookings: readonly Booking[]) {
  const tokens = new Set(
    bookings.flatMap(
      (b) => (b.text + ' ' + (b.counterparty ?? '')).toLowerCase().match(/\p{L}{3,}/gu) ?? [],
    ),
  );
  const dates = bookings.flatMap((b) => (b.date ? [Date.parse(b.date)] : [])).sort((a, b) => a - b);
  const amounts = bookings.flatMap((b) => (b.amountOere === null ? [] : [b.amountOere]));
  if (dates.length > 1) {
    tokens.add('#repeated');
    tokens.add(
      '#months' + Math.round((dates.at(-1)! - dates[0]!) / (dates.length - 1) / 2629800000),
    );
    tokens.add(new Set(amounts).size > 1 ? '#variable' : '#stable');
  }
  return [...tokens];
}
export function trainBillModel(series: BillSequence[]) {
  return modelSchema.parse({
    version: 'bill-sequences-v1',
    examples: series.map((s) => ({ label: s.label, features: features(s.bookings) })),
  });
}
export function billPredictor(input: unknown) {
  const model = modelSchema.parse(input);
  return (bookings: readonly Booking[]): BillSubtype | null => {
    const observed = new Set(features(bookings));
    let best = 0;
    let label: BillSubtype | 'PURCHASE' | null = null;
    for (const example of model.examples) {
      const shared = example.features.filter((f) => observed.has(f));
      if (!shared.some((f) => !f.startsWith('#'))) continue;
      const score = shared.length / (observed.size + example.features.length - shared.length);
      if (score > best) {
        best = score;
        label = example.label;
      } else if (score === best && label !== example.label) label = null;
    }
    return best >= 0.3 && label !== 'PURCHASE' ? label : null;
  };
}
