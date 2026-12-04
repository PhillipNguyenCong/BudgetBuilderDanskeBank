import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { monthlyBillAllocation } from '@budget-builder/budget-core/allocations';
import { AppText } from '../../../foundation/components/AppText';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { TextField } from '../../../foundation/components/TextField';
import { colors, spacing } from '../../../foundation/theme/theme';
import { billFrequencyLabels, formatDkk } from '../../budget-shared';
import { isAmountInput, parseAmount, type DraftRow } from '../editor/draft';
import { hasIncompleteCarCost, type CarChecklistItem } from '../editor/carChecklist';
import { BillFrequencyPicker } from './BillFrequencyPicker';

function CostFields({
  row,
  label,
  prefix,
  requireFrequency,
  optionalAmount,
  onChange,
}: {
  row: DraftRow;
  label: string;
  prefix: string;
  requireFrequency?: boolean;
  optionalAmount?: boolean;
  onChange: (row: DraftRow) => void;
}) {
  const unit =
    row.carExpense?.basis === 'MONTHLY_RESERVE' ? 'Amount per month' : 'Amount per payment';
  return (
    <>
      <TextField
        label={label}
        accessibilityLabel={prefix + ' amount in DKK'}
        accessibilityHint={unit}
        value={row.input}
        keyboardType="decimal-pad"
        maxLength={24}
        returnKeyType="done"
        submitBehavior="blurAndSubmit"
        appearance="bubble"
        placeholder={unit}
        placeholderTextColor={colors.muted}
        suffix={row.input.trim() ? 'kr.' : undefined}
        error={parseAmount(row).error}
        onChangeText={(input) => {
          if (isAmountInput(input)) onChange({ ...row, input });
        }}
      />
      <BillFrequencyPicker
        row={row}
        prefix={prefix}
        requireFrequency={requireFrequency ?? false}
        optionalAmount={optionalAmount ?? false}
        onChange={onChange}
      />
    </>
  );
}

function CarCostRow({
  item,
  onChange,
}: {
  item: CarChecklistItem;
  onChange: (item: CarChecklistItem) => void;
}) {
  // Keep incomplete detected bills open while the user fills in their amounts.
  const [openRows] = useState(
    () =>
      new Set(
        item.existingRows
          .filter((row) => parseAmount(row).amount === undefined)
          .map((row) => row.id),
      ),
  );
  return (
    <View style={styles.item}>
      {item.existingRows.length ? (
        <>
          <AppText variant="label">{item.label}</AppText>
          {item.existingRows.map((row, index) => {
            const amount = parseAmount(row).amount;
            const frequency = row.frequency ?? 'MONTHLY';
            const fields = (
              <CostFields
                row={row}
                label={row.label}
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
              <View key={row.id} style={styles.group}>
                {amount !== undefined ? (
                  <AppText variant="small">
                    {row.carExpense?.basis === 'MONTHLY_RESERVE'
                      ? formatDkk(amount) + ' monthly reserve'
                      : formatDkk(amount) +
                        ' · ' +
                        billFrequencyLabels[frequency] +
                        (frequency === 'MONTHLY'
                          ? ''
                          : ' · ' + formatDkk(monthlyBillAllocation(amount, frequency)) + '/month')}
                  </AppText>
                ) : (
                  <AppText variant="small">Enter the amount for this included bill.</AppText>
                )}
                {row.suggestionConfidence === 'POSSIBLE' ? (
                  <AppText variant="small">Possible bill · recurrence unconfirmed</AppText>
                ) : null}
                {row.sourceFrequencyKnown === false ? (
                  <AppText variant="small">Payment frequency unconfirmed</AppText>
                ) : null}
                {openRows.has(row.id) ? (
                  fields
                ) : (
                  <Disclosure label={'Edit ' + row.label}>{fields}</Disclosure>
                )}
              </View>
            );
          })}
        </>
      ) : (
        <>
          {item.row.suggestionConfidence === 'POSSIBLE' ? (
            <AppText variant="small">
              Possible bill: {item.row.label}. Check the payment amount and frequency, or clear the
              amount to leave it out.
            </AppText>
          ) : null}
          <CostFields
            row={item.row}
            label={item.label}
            prefix={item.label}
            requireFrequency={item.kind === 'VEHICLE_TAX'}
            optionalAmount
            onChange={(row) => onChange({ ...item, row })}
          />
        </>
      )}
    </View>
  );
}

export function CarExpenseChecklist({
  items,
  hasFuelBill,
  onChange,
}: {
  items: CarChecklistItem[];
  hasFuelBill: boolean;
  onChange: (item: CarChecklistItem) => void;
}) {
  const service = items.find((item) => item.kind === 'MAINTENANCE');
  return (
    <View style={styles.group}>
      <AppText variant="small">Enter what you pay. You can leave unknown costs blank.</AppText>
      {items
        .filter((item) => item.kind !== 'MAINTENANCE')
        .map((item) => (
          <CarCostRow key={item.kind} item={item} onChange={onChange} />
        ))}
      <Disclosure label="Other car costs">
        {service ? <CarCostRow item={service} onChange={onChange} /> : null}
        <AppText variant="small">
          Add loan or lease payments, parking permits and roadside assistance in Fixed expenses if
          you pay them separately.
        </AppText>
        <AppText variant="small">
          Consider setting aside savings for repairs and replacement tyres.
        </AppText>
      </Disclosure>
      {service && hasIncompleteCarCost(service) ? (
        <AppText variant="small" accessibilityRole="alert">
          Check the service amount under Other car costs.
        </AppText>
      ) : null}
      <AppText variant="small">Budget for fuel and pay-as-you-go charging under Spending.</AppText>
      {hasFuelBill ? (
        <AppText variant="small" accessibilityRole="alert">
          Fuel or charging is already in Fixed expenses. Review that bill in the editor.
        </AppText>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  group: { gap: spacing.small },
  item: {
    gap: spacing.small,
    paddingTop: spacing.small,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
});
