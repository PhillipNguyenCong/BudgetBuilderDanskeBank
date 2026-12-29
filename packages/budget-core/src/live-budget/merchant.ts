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

/** Require independent merchant-type evidence before using a generative suggestion. */
export function corroboratedCategory(label: string, choice: Category | 'REVIEW'): Category | null {
  const words =
    ' ' +
    label
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}]+/gu, ' ') +
    ' ';
  if (/ (mobilepay|paypal|transfer|overførsel|payment|refund|subscription|abonnement) /.test(words))
    return null;
  const food =
    / (dagligvarer|supermarked|supermarket|groceries|grocery|bageri|bakery|food hall|grønthandler|købmand|grocery store) /.test(
      words,
    );
  const leisure =
    / (cinema|biograf|teater|theatre|theater|koncert|concert|cafe|café|restaurant|museum|bowling|bookstore|boghandel|clothing|electronics|department store|tøjbutik) /.test(
      words,
    );
  if (food === leisure) return null;
  return choice === (food ? 'GROCERIES' : 'FUN') ? choice : null;
}
