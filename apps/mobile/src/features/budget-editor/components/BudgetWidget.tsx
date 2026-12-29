import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { PressFeedback } from '../../../foundation/components/PressFeedback';
import { Card } from '../../../foundation/components/Card';
import { widgetColor, WidgetIcon } from '../../budget-shared';
import { widgetTotal, type DraftWidget } from '../editor/draft';
import { WidgetAmount } from './WidgetAmount';
import { WidgetHeader } from './WidgetHeader';

export function BudgetWidget({
  widget,
  onOpen,
  onChange,
  onAmountBlur,
  onAddRow,
}: {
  widget: DraftWidget;
  onOpen: () => void;
  onChange: (widget: DraftWidget) => void;
  onAmountBlur: (rowId: string) => void;
  onAddRow?: (() => void) | undefined;
}) {
  const { fontScale } = useWindowDimensions();
  const card = (
    <Card
      style={[
        styles.card,
        {
          backgroundColor: widgetColor(widget.type, widget.purpose).background,
        },
      ]}
    >
      <View style={styles.outerRow}>
        <WidgetIcon type={widget.type} purpose={widget.purpose} />
        <View
          style={[
            styles.row,
            fontScale > 1.3 && { flexDirection: 'column', alignItems: 'stretch' },
          ]}
        >
          <View style={styles.nameCell}>
            <WidgetHeader widget={widget} showSavedName={!!onAddRow} />
          </View>
          <View style={[styles.amountCell, fontScale > 1.3 && { width: '100%' }]}>
            <WidgetAmount
              widget={widget}
              onChange={onChange}
              onAmountBlur={onAmountBlur}
              onAddRow={onAddRow}
            />
          </View>
        </View>
      </View>
    </Card>
  );
  if (widget.type !== 'FIXED_EXPENSE') return card;
  const hasAmount = widget.rows.some((row) => row.input.trim() !== '');
  return (
    <PressFeedback
      accessibilityRole="button"
      accessibilityLabel={`${hasAmount ? 'Edit bills' : 'Add bills'} to ${widget.name || 'Unnamed widget'}`}
      accessibilityHint="Opens the bill list"
      accessibilityValue={{ text: hasAmount ? widgetTotal(widget) : 'No bill amounts entered' }}
      onPress={onOpen}
    >
      {card}
    </PressFeedback>
  );
}
const styles = StyleSheet.create({
  card: { borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12 },
  outerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  nameCell: { flex: 1, flexBasis: 0, minWidth: 0, alignItems: 'flex-start' },
  amountCell: { width: '52%', minWidth: 0, gap: 0 },
});
