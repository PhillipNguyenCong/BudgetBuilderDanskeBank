import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { TextField } from '../../../foundation/components/TextField';
import { formatDkk } from '../../budget-shared';
import { colors, fonts, spacing } from '../../../foundation/theme/theme';
import { isAmountInput, parseAmount, widgetTotal, type DraftWidget } from '../editor/draft';

export function WidgetAmount({
  widget,
  onChange,
  onAmountBlur,
  onAddRow,
}: {
  widget: DraftWidget;
  onChange: (widget: DraftWidget) => void;
  onAmountBlur: (rowId: string) => void;
  onAddRow?: (() => void) | undefined;
}) {
  const name = widget.name || 'Unnamed widget';
  const fixed = widget.type === 'FIXED_EXPENSE';
  const total = widgetTotal(widget);
  const numericTotal = total.endsWith(' kr.');
  const hasBillInput = fixed && widget.rows.some((item) => item.input.trim() !== '');
  return (
    <>
      {!fixed && widget.rows.length === 0 && onAddRow ? (
        <Button label={`Add amount to ${name}`} variant="secondary" onPress={onAddRow} />
      ) : !fixed && (widget.rows.length === 1 || widget.type === 'INCOME' || onAddRow) ? (
        widget.rows.map((row, index) => (
          <TextField
            key={row.id}
            containerStyle={styles.cell}
            appearance="bubble"
            style={[styles.mainInput, styles.alignRight]}
            label={widget.rows.length > 1 ? row.label : 'DKK / month'}
            keyboardDone
            hideLabel={widget.rows.length === 1}
            suffix={row.input.trim() ? 'kr.' : undefined}
            placeholder="Angiv beløb"
            placeholderTextColor={colors.muted}
            accessibilityHint="Monthly amount in DKK"
            accessibilityLabel={
              widget.rows.length === 1
                ? `${name} row 1 amount in DKK`
                : `${name}, ${row.label}, row ${index + 1} amount in DKK`
            }
            value={row.input}
            displayValue={
              parseAmount(row).amount !== undefined
                ? formatDkk(parseAmount(row).amount!).replace(/ kr\.$/, '')
                : row.input
            }
            keyboardType="decimal-pad"
            maxLength={24}
            error={parseAmount(row).error}
            onBlur={() => onAmountBlur(row.id)}
            onChangeText={(input) => {
              if (isAmountInput(input))
                onChange({
                  ...widget,
                  rows: widget.rows.map((item) => (item.id === row.id ? { ...row, input } : item)),
                });
            }}
          />
        ))
      ) : (
        <View style={styles.cell}>
          {fixed ? (
            <View style={[styles.amountSurface, styles.actionSurface]}>
              <AppText
                variant="heading"
                style={[styles.amountText, !hasBillInput && styles.actionText]}
                numberOfLines={hasBillInput && numericTotal ? 1 : undefined}
                adjustsFontSizeToFit={hasBillInput && numericTotal}
                minimumFontScale={0.7}
              >
                {hasBillInput && numericTotal ? (
                  <>
                    {total.slice(0, -4)}
                    <AppText style={styles.currency}> kr.</AppText>
                  </>
                ) : hasBillInput ? (
                  total
                ) : (
                  'Add bills'
                )}
              </AppText>
              <AppText variant="small" accessible={false} importantForAccessibility="no">
                ›
              </AppText>
            </View>
          ) : (
            <View
              style={styles.amountSurface}
              accessible
              accessibilityLabel={`${name} monthly total: ${widgetTotal(widget)}`}
              accessibilityHint="Contains multiple preserved planning items."
            >
              <AppText variant="heading">{widgetTotal(widget)}</AppText>
            </View>
          )}
        </View>
      )}
    </>
  );
}
const styles = StyleSheet.create({
  alignRight: { textAlign: 'right' },
  actionSurface: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  currency: { fontSize: 14, fontWeight: '400' },
  actionText: { color: colors.blue },
  amountText: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontSize: 18,
    lineHeight: 24,
    fontFamily: fonts.semibold,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  mainInput: {
    borderColor: colors.line,
    fontSize: 18,
    lineHeight: 24,
    fontFamily: fonts.semibold,
    minHeight: 44,
    paddingVertical: 8,
  },
  amountSurface: {
    minHeight: 44,
    paddingVertical: 8,

    flexDirection: 'row',
    gap: spacing.small,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  cell: { minWidth: 0, gap: spacing.small },
});
