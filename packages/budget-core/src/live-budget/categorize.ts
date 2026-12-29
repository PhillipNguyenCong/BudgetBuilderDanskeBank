import type { BillSuggestion, Transaction } from '@budget-builder/contracts';
import { variableTransportation, transportPass } from './transportation.js';
import { billMatchScore } from '../bills/matching.js';
import { predictedSpendingMerchant, spendingMerchant, type MerchantPredictor } from './merchant.js';

/** Call after reconciliation and customer corrections. Saved assignments outrank new evidence. */
export function categorizePurchase(
  tx: Transaction,
  suggestions: readonly BillSuggestion[],
  predict?: MerchantPredictor,
  confirmedBillId?: string,
  planning = false,
) {
  if (confirmedBillId)
    return {
      category: 'FIXED_EXPENSE',
      billId: confirmedBillId,
      reason: 'Automatically matched the saved bill merchant connection.',
    } as const;
  if (variableTransportation(tx))
    return { category: 'TRANSPORTATION', reason: 'Recognized a transportation purchase.' } as const;
  const bills = suggestions.filter((b) => billMatchScore(tx, b.match) > 0);
  if (bills.length) {
    const bill = bills[0]!;
    if (
      planning &&
      bills.length === 1 &&
      bill.confidence === 'RECURRING' &&
      bill.frequency &&
      bill.amountOere !== null
    )
      return {
        category: 'FIXED_EXPENSE',
        billId: bill.id,
        subtype: bill.subtype,
        reason: bill.source.explanation,
      } as const;
    return {
      category: 'NEEDS_REVIEW',
      subtype: bills.length === 1 ? bill.subtype : undefined,
      reason: 'Possible bill. Review the agreement and payment frequency.',
    } as const;
  }
  if (transportPass(tx))
    return {
      category: 'NEEDS_REVIEW',
      reason: 'Possible commuter pass. Confirm the payment frequency.',
    } as const;
  const lookup = spendingMerchant(tx);
  const category = lookup ?? predictedSpendingMerchant(tx, predict);
  return {
    category: category ?? 'NEEDS_REVIEW',
    reason: lookup
      ? 'Automatically matched a recognised retailer.'
      : category
        ? 'Suggested by the merchant classifier.'
        : 'Unrecognised purchase.',
  } as const;
}
