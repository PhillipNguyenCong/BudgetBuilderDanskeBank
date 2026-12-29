import type { Transaction } from '@budget-builder/contracts';

type Merchant = Pick<Transaction, 'text' | 'counterparty'>;
function words(tx: Merchant) {
  return (
    ' ' +
    (tx.text + ' ' + (tx.counterparty ?? ''))
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ') +
    ' '
  );
}
export function transportPass(tx: Merchant) {
  return / (pendlerkort|pendler kort|månedskort|ungdomskort|commuter pass|monthly pass|season ticket|periodekort) /.test(
    words(tx),
  );
}
export function variableTransportation(tx: Merchant) {
  const label = words(tx);
  if (
    transportPass(tx) ||
    / (eats|ubereats|delivery|uber one|uberone|subscription|abonnement|membership|insurance|forsikring|mobilepay) /.test(
      label,
    )
  )
    return false;
  return / (dsb|db bahn|deutsche bahn|sj ab|rejsekort|rejsebillet|uber|taxi|taxa|easypark|parkman|parking|parkering|benzin|diesel|fuel|tankning|gasoline|petrol|gas station|fuel station|tankstation|ev charging|ladepunkt|ladestation|opladning af elbil) /.test(
    label,
  );
}
