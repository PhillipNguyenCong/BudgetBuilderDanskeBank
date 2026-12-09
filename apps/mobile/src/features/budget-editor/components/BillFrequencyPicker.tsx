import Animated from 'react-native-reanimated';
import { dropdownEnter, dropdownExit } from '../../../foundation/theme/motion';
import { PressFeedback } from '../../../foundation/components/PressFeedback';
import { monthlyBillAllocation } from '@budget-builder/budget-core/allocations';
import { BillFrequencySchema } from '@budget-builder/contracts';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
import { billFrequencyLabels, formatDkk } from '../../budget-shared';
import { parseAmount, type DraftRow } from '../editor/draft';

export function BillFrequencyPicker({
  row,
  prefix,
  onChange,
  requireFrequency = false,
  optionalAmount = false,
}: {
  row: DraftRow;
  prefix: string;
  onChange: (row: DraftRow) => void;
  requireFrequency?: boolean;
  optionalAmount?: boolean;
}) {
  const [choosingFrequency, setChoosingFrequency] = useState(false);
  const frequency = row.frequency ?? (requireFrequency ? undefined : 'MONTHLY');
  const label = frequency ? billFrequencyLabels[frequency] : 'Choose frequency';
  const parsed = parseAmount(row);
  const hasInput = row.input.trim() !== '';
  const showMonthly = (hasInput || !optionalAmount) && (frequency !== 'MONTHLY' || parsed.error);
  if (row.carExpense?.basis === 'MONTHLY_RESERVE')
    return <AppText variant="small">Monthly reserve · not a monthly bill</AppText>;
  return (
    <>
      <View style={styles.frequencyRow}>
        <PressFeedback
          accessibilityRole="button"
          accessibilityLabel={`${prefix} frequency: ${label}`}
          accessibilityState={{ expanded: choosingFrequency }}
          style={styles.frequencyButton}
          onPress={() => setChoosingFrequency(!choosingFrequency)}
        >
          <AppText variant="small" style={styles.action}>
            {label} {choosingFrequency ? '▴' : '▾'}
          </AppText>
        </PressFeedback>
        {showMonthly ? (
          <AppText variant="small" style={styles.monthly}>
            {parsed.amount === undefined
              ? hasInput
                ? 'Check amount'
                : 'Amount not entered'
              : frequency
                ? `${formatDkk(monthlyBillAllocation(parsed.amount, frequency))}/month`
                : 'Frequency required'}
          </AppText>
        ) : null}
      </View>
      {choosingFrequency ? (
        <Animated.View entering={dropdownEnter} exiting={dropdownExit} style={styles.choices}>
          {BillFrequencySchema.options.map((choice) => (
            <PressFeedback
              key={choice}
              accessibilityRole="radio"
              accessibilityLabel={`${prefix}: ${billFrequencyLabels[choice]}`}
              accessibilityState={{ checked: choice === frequency }}
              style={styles.frequencyButton}
              onPress={() => {
                onChange({ ...row, frequency: choice });
                setChoosingFrequency(false);
              }}
            >
              <AppText variant="small" style={styles.action}>
                {choice === frequency ? '✓ ' : ''}
                {billFrequencyLabels[choice]}
              </AppText>
            </PressFeedback>
          ))}
        </Animated.View>
      ) : null}
    </>
  );
}
const styles = StyleSheet.create({
  frequencyRow: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'center', gap: 4 },
  frequencyButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  action: { color: colors.blue, fontWeight: '600' },
  monthly: { flex: 1, textAlign: 'right', minWidth: 85 },
  choices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.medium,
    backgroundColor: colors.canvas,
    borderRadius: 8,
    padding: spacing.small,
  },
});
