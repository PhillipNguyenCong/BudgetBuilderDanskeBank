import type { HistoryMonth } from '@budget-builder/contracts';
import { View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { formatDkk } from '../../budget-shared';

const categoryLabels = {
  GROCERIES: 'Groceries',
  TRANSPORTATION: 'Transportation',
  FUN: 'Fun',
  FIXED_EXPENSE: 'Fixed expenses',
};
function ReviewItems({ items }: { items: HistoryMonth['review'] }) {
  const missing = items.filter((item) => item.amountOere === null);
  const review = items.filter((item) => item.amountOere !== null);
  return (
    <>
      {review.length > 0 ? (
        <Disclosure label={`Review transactions (${review.length})`}>
          {review.map((item) => (
            <AppText key={item.id} variant="small">
              {item.label} · {formatDkk(item.amountOere!)} · {item.reason}
            </AppText>
          ))}
        </Disclosure>
      ) : null}
      {missing.length > 0 ? (
        <Disclosure label={`Missing amounts (${missing.length})`}>
          <AppText variant="small">
            These records are excluded from spending totals until amounts are available.
          </AppText>
          {missing.map((item) => (
            <AppText key={item.id} variant="small">
              {item.label} · Amount unknown
              {item.category ? ' · ' + categoryLabels[item.category] : ''}
            </AppText>
          ))}
        </Disclosure>
      ) : null}
    </>
  );
}

export function MonthlySpendingEvidence({
  months,
  undated,
}: {
  months: HistoryMonth[] | undefined;
  undated: HistoryMonth['review'] | undefined;
}) {
  return (
    <>
      {months?.map((month) => (
        <View key={month.from}>
          <AppText variant="label">
            {month.from} to {month.to} ·{' '}
            {month.complete ? 'Complete month' : 'Partial month · observed only'}
          </AppText>
          <AppText>
            Groceries {formatDkk(month.groceriesOere)}
            {month.transportationOere !== undefined
              ? ` · Transportation ${formatDkk(month.transportationOere)}`
              : null}{' '}
            · Fun {formatDkk(month.funOere)} · Fixed expenses paid{' '}
            {formatDkk(month.fixedExpensesOere)}
          </AppText>
          <ReviewItems items={month.review} />
        </View>
      ))}
      {undated?.length ? (
        <View>
          <AppText>Transactions without a booking date</AppText>
          <ReviewItems items={undated} />
        </View>
      ) : null}
    </>
  );
}
