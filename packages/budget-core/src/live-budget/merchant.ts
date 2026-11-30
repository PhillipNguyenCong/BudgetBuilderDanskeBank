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
