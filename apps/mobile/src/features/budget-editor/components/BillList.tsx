import { useState, type ReactNode } from 'react';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  useReducedMotion,
} from 'react-native-reanimated';
import { PressFeedback } from '../../../foundation/components/PressFeedback';
import { easeOut } from '../../../foundation/theme/motion';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
import { type DraftWidget } from '../editor/draft';
import type { BillFocus } from '../hooks/useBillFocus';
import { BudgetRowEditor } from './BudgetRowEditor';

function NewBillRow({ children }: { children: ReactNode }) {
  const progress = useSharedValue(0);
  const height = useSharedValue(0);
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => ({
    height: height.value * progress.value,
    opacity: 0.6 + progress.value * 0.4,
  }));
  return (
    <Animated.View style={!reduced && [styles.reveal, style]}>
      <View
        style={!reduced && styles.rowContent}
        onLayout={({ nativeEvent }) => {
          if (reduced || !nativeEvent.layout.height) return;
          const firstLayout = height.value === 0;
          height.value = nativeEvent.layout.height;
          if (firstLayout) progress.value = withTiming(1, { duration: 180, easing: easeOut });
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

export function BillList({
  widget,
  onChange,
  onAddRow,
  focus,
  onAmountBlur,
}: {
  widget: DraftWidget;
  onChange: (widget: DraftWidget) => void;
  onAddRow: () => void;
  focus: BillFocus;
  onAmountBlur: (rowId: string) => void;
}) {
  const [initialRows] = useState(() => new Set(widget.rows.map((row) => row.id)));
  const name = widget.name || 'Unnamed widget';
  return (
    <>
      <View style={styles.sectionHeading}>
        <AppText variant="label" accessibilityRole="header">
          Bills
        </AppText>
        <AppText variant="small">
          {widget.rows.length} {widget.rows.length === 1 ? 'bill' : 'bills'}
        </AppText>
      </View>
      <View style={styles.billList}>
        {widget.rows.length === 0 ? (
          <AppText>No bills yet. Add a bill to plan an amount.</AppText>
        ) : null}
        {widget.rows.map((row, index) => {
          const Row = initialRows.has(row.id) ? View : NewBillRow;
          return (
            <Row key={row.id}>
              <BudgetRowEditor
                row={row}
                focus={focus}
                prefix={`${name} row ${index + 1}`}
                onAmountBlur={onAmountBlur}
                onChange={(value) =>
                  onChange({
                    ...widget,
                    rows: widget.rows.map((item) => (item.id === row.id ? value : item)),
                  })
                }
                onRemove={() =>
                  onChange({
                    ...widget,
                    rows: widget.rows.filter((item) => item.id !== row.id),
                  })
                }
              />
            </Row>
          );
        })}

        <PressFeedback
          accessibilityRole="button"
          accessibilityLabel={`Add bill to ${name}`}
          accessibilityState={{ disabled: widget.rows.length >= 1000 }}
          disabled={widget.rows.length >= 1000}
          onPress={() => focus.add(onAddRow)}
          style={styles.addBill}
        >
          <AppText variant="label">＋ Add bill</AppText>
        </PressFeedback>
      </View>
    </>
  );
}
const styles = StyleSheet.create({
  reveal: { overflow: 'hidden' },
  rowContent: { position: 'absolute', top: 0, left: 0, right: 0 },
  sectionHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.medium,
  },
  billList: { gap: 10 },
  addBill: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 14,
    backgroundColor: colors.white,
  },
});
