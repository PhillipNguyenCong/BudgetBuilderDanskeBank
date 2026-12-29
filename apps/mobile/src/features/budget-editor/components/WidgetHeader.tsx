import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { colors } from '../../../foundation/theme/theme';
import { typeLabels } from '../../budget-shared';
import { type DraftWidget } from '../editor/draft';

const descriptions = {
  INCOME: 'Monthly salary',
  FIXED_EXPENSE: 'Monthly bills',
  SPENDING: 'Monthly budget',
  SAVINGS: 'Monthly savings',
};

export function WidgetHeader({
  widget,
  showSavedName = false,
}: {
  widget: DraftWidget;
  showSavedName?: boolean;
}) {
  return (
    <View style={styles.column}>
      <View style={styles.titleRow}>
        <AppText variant="label" style={styles.title}>
          {showSavedName
            ? widget.name
            : widget.type === 'INCOME'
              ? 'Income'
              : widget.type === 'SPENDING'
                ? widget.purpose
                  ? widget.name
                  : 'Budget'
                : typeLabels[widget.type]}
        </AppText>
      </View>
      <AppText variant="small" style={styles.description}>
        {widget.purpose === 'GROCERIES'
          ? 'Monthly groceries'
          : widget.purpose === 'TRANSPORTATION'
            ? 'Monthly transportation'
            : widget.purpose === 'FUN'
              ? 'Monthly fun'
              : widget.type === 'INCOME' &&
                  widget.rows.some((row) => row.id === 'su' || row.id === 'extra-pay')
                ? 'Monthly income'
                : descriptions[widget.type]}
      </AppText>
    </View>
  );
}
const styles = StyleSheet.create({
  column: { alignItems: 'flex-start', gap: 2 },
  titleRow: { justifyContent: 'center' },
  title: { fontSize: 16, lineHeight: 22 },
  description: { fontSize: 12, lineHeight: 16, color: colors.muted },
});
