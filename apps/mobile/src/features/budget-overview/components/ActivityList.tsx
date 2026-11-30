import type { Budget, ClassifiedTransaction } from '@budget-builder/contracts';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
import { formatDkk } from '../../budget-shared';
import { budgetDateLabel } from './budgetMonth';
export function transactionAmount(tx: ClassifiedTransaction['transaction']) {
  if (tx.amountOere === null) return 'Amount unavailable';
  const sign = tx.direction === 'DEBIT' ? '− ' : tx.direction === 'CREDIT' ? '+ ' : '';
  return `${sign}${formatDkk(tx.amountOere)}`;
}
export function ActivityList({
  items,
  budget,
  onOpen,
  emptyLabel = 'No recorded transactions in this view.',
  showPot = true,
}: {
  items: ClassifiedTransaction[];
  budget: Budget;
  onOpen?: (item: ClassifiedTransaction) => void;
  emptyLabel?: string;
  showPot?: boolean;
}) {
  return (
    <View style={styles.list}>
      {!items.length ? <AppText>{emptyLabel}</AppText> : null}
      {items.map((item) => {
        const tx = item.transaction;
        const name = tx.text || tx.counterparty || 'Transaction';
        const date = tx.date ? budgetDateLabel(tx.date) : 'Date unknown';
        const status = tx.status === 'UNKNOWN' ? 'Status unknown' : tx.status.toLowerCase();
        const pot =
          showPot && item.potId
            ? (budget.plan.pots.find(({ id }) => id === item.potId)?.name ?? 'Unavailable pot')
            : undefined;
        const detail = [
          date,
          status,
          tx.direction === 'UNKNOWN' && 'Direction unknown',
          item.kind !== 'EXPENSE' &&
            (item.kind === 'UNKNOWN' ? 'Uncertain classification' : item.kind.toLowerCase()),
          pot,
          item.needsReview && 'Needs review',
        ]
          .filter(Boolean)
          .join(' · ');
        const amount = transactionAmount(tx);
        const content = (
          <>
            <View style={styles.amountRow}>
              <AppText variant="label" style={styles.name}>
                {name}
              </AppText>
              <AppText variant="label" style={styles.amount}>
                {amount}
              </AppText>
            </View>
            <AppText variant="small" style={styles.detail}>
              {detail}
            </AppText>
            {onOpen ? (
              <AppText variant="small" style={styles.link}>
                View classification
              </AppText>
            ) : null}
          </>
        );
        return onOpen ? (
          <Pressable
            key={tx.id}
            accessibilityRole="button"
            accessibilityLabel={`View ${name} classification`}
            accessibilityValue={{
              text: `${amount} · ${detail}`,
            }}
            accessibilityHint="Opens the classification explanation and optional correction."
            onPress={() => onOpen(item)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            {content}
          </Pressable>
        ) : (
          <View key={tx.id} style={styles.row}>
            {content}
          </View>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  list: { gap: spacing.medium },
  row: {
    padding: spacing.large,
    minHeight: 44,
    backgroundColor: colors.white,
    borderRadius: 20,
    gap: spacing.small,
  },
  amountRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.small,
  },
  name: { flexShrink: 1 },
  amount: { fontVariant: ['tabular-nums'] },
  detail: { color: colors.muted },
  link: { color: colors.blue },
  pressed: { opacity: 0.75 },
});
