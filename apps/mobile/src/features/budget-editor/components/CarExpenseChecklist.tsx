import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { monthlyBillAllocation } from '@budget-builder/budget-core/allocations';
import { AppText } from '../../../foundation/components/AppText';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { TextField } from '../../../foundation/components/TextField';
import { colors, spacing } from '../../../foundation/theme/theme';
import { billFrequencyLabels, formatDkk } from '../../budget-shared';
import { isAmountInput, parseAmount, type DraftRow } from '../editor/draft';
import type { CarChecklistItem } from '../editor/carChecklist';
import { BillFrequencyPicker } from './BillFrequencyPicker';

function CostFields({
  row,
  prefix,
  onChange,
}: {
  row: DraftRow;
  prefix: string;
  onChange: (row: DraftRow) => void;
}) {
  const unit =
    row.carExpense?.basis === 'MONTHLY_RESERVE'
      ? 'DKK / month to set aside'
      : row.carExpense?.kind === 'TYRES'
        ? 'DKK per tyre change'
        : 'DKK / payment';
  return (
    <>
      <TextField
        label={unit}
        accessibilityLabel={prefix + ' amount in DKK'}
        accessibilityHint={unit}
        value={row.input}
        keyboardType="decimal-pad"
        maxLength={24}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        placeholder="Enter amount"
        error={parseAmount(row).error}
        onChangeText={(input) => {
          if (isAmountInput(input)) onChange({ ...row, input });
        }}
      />
      <BillFrequencyPicker row={row} prefix={prefix} onChange={onChange} />
    </>
  );
}

export function CarExpenseChecklist({
  items,
  remaining,
  onChange,
}: {
  items: CarChecklistItem[];
  remaining: number;
  onChange: (item: CarChecklistItem) => void;
}) {
  // Keep groups stable while typing so a completed amount never moves the focused field.
  const [needsInput] = useState(
    () =>
      new Set(
        items
          .filter(
            (item) =>
              !item.existingRows.length ||
              item.existingRows.some((row) => parseAmount(row).amount === undefined),
          )
          .map((item) => item.kind),
      ),
  );
  return (
    <View style={styles.content}>
      <AppText accessibilityLiveRegion="polite">
        {remaining === 0
          ? 'All car costs reviewed'
          : remaining + (remaining === 1 ? ' category needs' : ' categories need') + ' an answer'}
      </AppText>
      {[true, false].map((needs) => {
        const group = items.filter((item) => needsInput.has(item.kind) === needs);
        if (!group.length) return null;
        return (
          <View key={String(needs)} style={styles.content}>
            <AppText variant="label" accessibilityRole="header">
              {needs ? 'Needs your input' : 'Already included'}
            </AppText>
            {group.map((item) => (
              <View key={item.kind} style={styles.item}>
                <AppText variant="label">{item.label}</AppText>
                {item.existingRows.length ? (
                  item.existingRows.map((row, index) => {
                    const amount = parseAmount(row).amount;
                    const fields = (
                      <CostFields
                        row={row}
                        prefix={item.label + ' included bill ' + (index + 1)}
                        onChange={(value) =>
                          onChange({
                            ...item,
                            existingRows: item.existingRows.map((current) =>
                              current.id === row.id ? value : current,
                            ),
                          })
                        }
                      />
                    );
                    return (
                      <View key={row.id} style={styles.content}>
                        <AppText>{row.label}</AppText>
                        {amount !== undefined ? (
                          <AppText variant="small">
                            {row.carExpense?.basis === 'MONTHLY_RESERVE'
                              ? formatDkk(amount) + ' monthly reserve'
                              : formatDkk(amount) +
                                ' · ' +
                                billFrequencyLabels[row.frequency ?? 'MONTHLY'] +
                                ' · ' +
                                formatDkk(monthlyBillAllocation(amount, row.frequency)) +
                                '/month'}
                          </AppText>
                        ) : null}
                        {row.suggestionConfidence === 'POSSIBLE' ? (
                          <AppText variant="small">Possible bill · recurrence unconfirmed</AppText>
                        ) : null}
                        {needs ? (
                          fields
                        ) : (
                          <Disclosure label={'Edit ' + row.label}>{fields}</Disclosure>
                        )}
                      </View>
                    );
                  })
                ) : (
                  <>
                    <View style={styles.choices}>
                      {[true, false].map((include) => {
                        const label = include ? 'Add amount' : 'Skip';
                        return (
                          <Pressable
                            key={label}
                            accessibilityRole="radio"
                            accessibilityLabel={item.label + ': ' + label}
                            accessibilityState={{ checked: item.include === include }}
                            onPress={() => onChange({ ...item, include })}
                            style={[styles.choice, item.include === include && styles.selected]}
                          >
                            <AppText>
                              {item.include === include ? '✓ ' : ''}
                              {label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    {item.include ? (
                      <CostFields
                        row={item.row}
                        prefix={item.label}
                        onChange={(row) => onChange({ ...item, row })}
                      />
                    ) : null}
                  </>
                )}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.small },
  item: {
    gap: spacing.small,
    paddingVertical: spacing.medium,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.medium },
  choice: {
    minHeight: 44,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.medium,
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  selected: { backgroundColor: colors.tint },
});
