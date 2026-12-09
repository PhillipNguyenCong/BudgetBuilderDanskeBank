import type { Category, MerchantFeatures } from './merchant-model.js';
import type { Transaction } from '@budget-builder/contracts';

export function spendingMerchant({
  text,
  counterparty,
}: Pick<Transaction, 'text' | 'counterparty'>) {
  const merchant = ` ${`${counterparty ?? ''} ${text}`
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')} `;
  if (
    / (netto|rema 1000|føtex|foetex|bilka|lidl|meny|superbrugsen|kvickly|365discount|dagli brugsen) /.test(
      merchant,
    )
  )
    return 'GROCERIES';
  if (
    / (matas|ikea|elgiganten|power|zalando|h m|cinemaxx|nordisk film|espresso house) /.test(
      merchant,
    )
  )
    return 'FUN';
  return null;
}

export type MerchantPredictor = (features: MerchantFeatures) => Category | null;

export function predictedSpendingMerchant(tx: Transaction, predict?: MerchantPredictor) {
  if (
    !predict ||
    tx.amountOere === null ||
    !tx.date ||
    tx.status !== 'BOOKED' ||
    tx.direction !== 'DEBIT' ||
    tx.transferEvidence ||
    tx.issues.some((issue) => issue.code === 'SOURCE_ID_COLLISION')
  )
    return null;
  return predict({
    merchant: tx.counterparty ?? '',
    text: tx.text,
    oere: tx.amountOere,
    mcc: tx.mcc,
  });
}
