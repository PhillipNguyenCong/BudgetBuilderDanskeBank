import type { HistoryMonth } from '@budget-builder/contracts';
import { View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { formatDkk } from '../../budget-shared';

function ReviewItems({ items }: { items: HistoryMonth['review'] }) {
  if (!items.length) return null;
  return (
    <Disclosure label={`Review transactions (${items.length})`}>
      {items.map((item) => (
        <AppText key={item.id} variant="small">
          {item.label} · {item.amountOere === null ? 'Amount unknown' : formatDkk(item.amountOere)}{' '}
          · {item.reason}
        </AppText>
      ))}
    </Disclosure>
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
            Groceries {formatDkk(month.groceriesOere)} · Fun {formatDkk(month.funOere)} · Fixed
            expenses paid {formatDkk(month.fixedExpensesOere)}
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
