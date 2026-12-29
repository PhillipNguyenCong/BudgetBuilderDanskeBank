import { PressFeedback } from '../../../foundation/components/PressFeedback';
import { useEffect, useRef, type ComponentRef } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { monthlyBillAllocation, isVariableCarCost } from '@budget-builder/budget-core/allocations';
import { AppText } from '../../../foundation/components/AppText';
import { Disclosure } from '../../../foundation/components/Disclosure';
import { billFrequencyLabels, formatDkk } from '../../budget-shared';
import { hasIncompleteCarCost } from '../editor/carChecklist';
import { Button } from '../../../foundation/components/Button';
import { colors, spacing } from '../../../foundation/theme/theme';
import { useAutoBudget, type AutoBudgetOptions } from '../hooks/useAutoBudget';
import { parseAmount } from '../editor/draft';
import { MonthlySpendingEvidence } from './MonthlySpendingEvidence';
import { CarExpenseChecklist } from './CarExpenseChecklist';

export function AutoBudgetAction(props: AutoBudgetOptions) {
  const {
    status,
    error,
    incomeIssue,
    evidence,
    outcome,
    notes,
    open,
    close,
    confirm,
    carChoice,
    setCarChoice,
    checklist,
    setChecklist,
    finishCarReview,
  } = useAutoBudget(props);
  const { disabled } = props;
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const heading = useRef<ComponentRef<typeof View>>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    let frame: number | undefined;
    if (status === 'closed' && wasOpen.current) {
      frame = requestAnimationFrame(() => {
        if (trigger.current) AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
      });
    }
    if (status === 'car-review')
      frame = requestAnimationFrame(() => {
        if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
      });
    wasOpen.current = status !== 'closed';
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [status]);
  const incompleteCarCosts = checklist.some(hasIncompleteCarCost);
  const hasFuelBill =
    status === 'car-review' &&
    props.draft.widgets.some(
      (widget) => widget.type === 'FIXED_EXPENSE' && widget.rows.some(isVariableCarCost),
    );
  const possible =
    outcome?.draft.widgets
      .filter((widget) => widget.type === 'FIXED_EXPENSE')
      .flatMap((widget) => widget.rows)
      .filter((row) => row.suggestionConfidence === 'POSSIBLE').length ?? 0;
  return (
    <>
      <View
        accessibilityElementsHidden={disabled || status !== 'closed'}
        importantForAccessibility={disabled || status !== 'closed' ? 'no-hide-descendants' : 'auto'}
      >
        <Button
          ref={trigger}
          label="Create Auto Budget"
          variant="secondary"
          disabled={disabled || status !== 'closed'}
          onPress={() => {
            Keyboard.dismiss();
            open();
          }}
        />
      </View>
      {incomeIssue ? (
        <AppText accessibilityRole="alert">
          {incomeIssue} Update your monthly take-home pay in the Income field below.
        </AppText>
      ) : null}
      {outcome && outcome.draft === props.draft ? (
        <View
          style={styles.result}
          accessibilityLiveRegion="polite"
          accessibilityElementsHidden={disabled || status !== 'closed'}
          importantForAccessibility={
            disabled || status !== 'closed' ? 'no-hide-descendants' : 'auto'
          }
        >
          <AppText variant="heading" accessibilityRole="header">
            Your monthly budget is ready to review
          </AppText>
          {Object.entries({
            Bills: outcome.allocation.fixedExpensesOere,
            Groceries: outcome.allocation.groceriesOere,
            ...(outcome.allocation.transportationOere !== undefined
              ? { Transportation: outcome.allocation.transportationOere }
              : {}),
            Fun: outcome.allocation.funOere,
            Savings: outcome.allocation.savingsOere,
          }).map(([label, value]) => (
            <View
              key={label}
              accessible
              accessibilityLabel={label + ' ' + formatDkk(value)}
              style={styles.amountRow}
            >
              <AppText>{label}</AppText>
              <AppText variant="label">{formatDkk(value)}</AppText>
            </View>
          ))}
          {outcome.usedFallback && outcome.allocation.transportationOere !== undefined ? (
            <AppText>Transportation was reserved before splitting the remaining income.</AppText>
          ) : null}
          {outcome.usedFallback ? (
            <AppText accessibilityRole="alert">
              Provisional estimate. There is not enough reliable monthly history, so we used your
              income and available bills. Review the amounts before saving.
            </AppText>
          ) : null}
          {outcome.incompleteBills > 0 ? (
            <AppText accessibilityRole="alert">
              Complete the name, amount and payment frequency for {outcome.incompleteBills} bill(s)
              before continuing. These bills are excluded from the estimate.
            </AppText>
          ) : null}
          {outcome.shortfallOere > 0 ? (
            <AppText accessibilityRole="alert">
              Bills exceed your monthly income by {formatDkk(outcome.shortfallOere)}. Update income
              or bills before continuing.
            </AppText>
          ) : null}
          {outcome.allocation.groceriesOere === 0 ? (
            <AppText accessibilityRole="alert">
              Groceries is zero. Adjust the amounts to make room for food before saving if needed.
            </AppText>
          ) : null}
          {possible ? (
            <AppText>
              {possible} possible bill{possible === 1 ? '' : 's'} included. Review them in Fixed
              expenses before saving.
            </AppText>
          ) : null}
          {outcome.allocation.fixedExpensesOere === 0 ? (
            <AppText>No bill amounts were found. Check for missing bills before saving.</AppText>
          ) : null}
          {outcome.history?.transportationOere &&
          outcome.history.transportationOere > (outcome.allocation.transportationOere ?? 0) ? (
            <AppText accessibilityRole="alert">
              Transportation is below the historical amount of{' '}
              {formatDkk(outcome.history.transportationOere)}.
            </AppText>
          ) : null}
          {outcome.history &&
          (outcome.history.funOere > outcome.allocation.funOere ||
            outcome.history.groceriesOere > outcome.allocation.groceriesOere) ? (
            <AppText accessibilityRole="alert">
              To fit your income, Fun was reduced by{' '}
              {formatDkk(outcome.history.funOere - outcome.allocation.funOere)}
              {' and Groceries by '}
              {formatDkk(outcome.history.groceriesOere - outcome.allocation.groceriesOere)}.
            </AppText>
          ) : null}
          <Disclosure label="How we calculated this">
            {outcome.history ? (
              <AppText>
                {outcome.history.completeMonths === 1
                  ? 'Initial estimate from one complete month'
                  : 'Used median monthly spending'}{' '}
                from {outcome.history.from} to {outcome.history.to}. Balanced shares surplus equally
                between Fun and Savings. Higher essential costs reduce the savings target.{' '}
                {outcome.history.reviewCount} records need review, including{' '}
                {formatDkk(outcome.history.excludedOere)} in known debits excluded from the
                calculation.
              </AppText>
            ) : (
              <AppText>
                {outcome.allocation.split === 'BILLS_FIRST'
                  ? 'Bills take priority. Any income left after bills goes to Groceries.'
                  : outcome.allocation.split === '85/5/10'
                    ? 'Your bills exceed half your income. With 85/5/10, bills and groceries share 85%, Fun gets 5% and Savings gets 10%.'
                    : 'With 50/30/20, bills and groceries share 50% of income, Fun gets 30% and Savings gets 20%.'}{' '}
                Groceries gets the amount left after bills.
              </AppText>
            )}
            <MonthlySpendingEvidence
              months={outcome.observedMonths}
              undated={outcome.undatedReview}
            />
            {outcome.draft.widgets
              .filter((widget) => widget.type === 'FIXED_EXPENSE')
              .flatMap((widget) => widget.rows)
              .map((row) => {
                const amount = parseAmount(row).amount;
                return amount === undefined ? null : (
                  <AppText key={row.id} variant="small">
                    {row.label} · {formatDkk(amount)} ·{' '}
                    {billFrequencyLabels[row.frequency ?? 'MONTHLY']} ·{' '}
                    {formatDkk(monthlyBillAllocation(amount, row.frequency))}/month.{' '}
                    {row.source?.explanation ?? 'Entered in the budget draft.'}
                  </AppText>
                );
              })}
            {notes.map((note, index) => (
              <AppText key={index} variant="small">
                {note}
              </AppText>
            ))}
          </Disclosure>
        </View>
      ) : null}
      {status !== 'closed' ? (
        <Modal
          testID="auto-budget-confirmation"
          visible
          transparent
          animationType="fade"
          onRequestClose={close}
          onShow={() => {
            if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
          }}
        >
          <SafeAreaProvider>
            <SafeAreaView style={styles.backdrop} accessibilityViewIsModal>
              <KeyboardAvoidingView
                style={{ flex: 1 }}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              >
                <ScrollView
                  contentContainerStyle={styles.viewport}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                >
                  <View style={styles.dialog}>
                    <View ref={heading} accessible accessibilityRole="header">
                      <AppText variant="heading">
                        {status === 'car-review'
                          ? 'Your car expenses'
                          : status === 'loading'
                            ? 'Finding bills…'
                            : 'Do you have a car?'}
                      </AppText>
                    </View>
                    {status === 'car-review' ? (
                      <>
                        <CarExpenseChecklist
                          items={checklist}
                          hasFuelBill={hasFuelBill}
                          onChange={(item) =>
                            setChecklist((items) =>
                              items.map((current) => (current.kind === item.kind ? item : current)),
                            )
                          }
                        />
                        {error ? (
                          <AppText accessibilityRole="alert" accessibilityLiveRegion="assertive">
                            {error} Your budget draft has not changed.
                          </AppText>
                        ) : null}
                        <Button
                          label="Fill in my budget"
                          onPress={() => {
                            Keyboard.dismiss();
                            finishCarReview();
                          }}
                          disabled={disabled || incompleteCarCosts}
                        />
                      </>
                    ) : (
                      <>
                        {status !== 'loading' ? (
                          <View style={styles.question}>
                            {(['yes', 'no'] as const).map((choice) => (
                              <PressFeedback
                                key={choice}
                                accessibilityRole="radio"
                                accessibilityLabel={
                                  choice === 'yes' ? 'Yes, I have a car' : 'No, I do not have a car'
                                }
                                accessibilityState={{ checked: carChoice === choice }}
                                onPress={() => setCarChoice(choice)}
                                style={[styles.carChoice, carChoice === choice && styles.selected]}
                              >
                                <AppText>
                                  {carChoice === choice ? '✓ ' : ''}
                                  {choice === 'yes' ? 'Yes' : 'No'}
                                </AppText>
                              </PressFeedback>
                            ))}
                          </View>
                        ) : null}
                        {status !== 'loading' ? (
                          <>
                            <AppText>
                              We use your income, bills and available spending history to fill in
                              Groceries, Fun and Savings.
                            </AppText>
                            <AppText variant="small">
                              This replaces those three amounts and keeps your bill edits. You can
                              adjust everything before saving.
                            </AppText>
                            <Disclosure label="How we calculate it">
                              <AppText>
                                One complete month gives an initial estimate. With more history we
                                use the median for Groceries and Fun across up to twelve complete
                                months. Partial months show observed spending. When monthly history
                                is insufficient, we estimate from income and available bills. Review
                                possible annual bills under Add bills.
                              </AppText>
                            </Disclosure>
                          </>
                        ) : null}
                        {status === 'loading' ? (
                          <>
                            <ActivityIndicator accessibilityLabel="Allocating budget" />
                            <AppText accessibilityLiveRegion="polite">
                              Checking your account for recurring and possible bills…
                            </AppText>
                          </>
                        ) : status === 'error' ? (
                          <AppText accessibilityRole="alert" accessibilityLiveRegion="assertive">
                            {error} Auto allocation has not changed your draft.
                          </AppText>
                        ) : null}
                        {status === 'error' && evidence ? (
                          <MonthlySpendingEvidence
                            months={evidence.observedMonths}
                            undated={evidence.undatedReview}
                          />
                        ) : null}
                        {status !== 'loading' ? (
                          <Button
                            label={
                              status === 'error'
                                ? 'Try again'
                                : carChoice === 'yes'
                                  ? 'Review car costs'
                                  : carChoice === 'no'
                                    ? 'Fill in my budget'
                                    : 'Continue'
                            }
                            onPress={() => void confirm()}
                            disabled={disabled || carChoice === null}
                          />
                        ) : null}
                      </>
                    )}
                    <Button
                      label={status === 'loading' ? 'Cancel allocation' : 'Cancel'}
                      variant="secondary"
                      onPress={close}
                    />
                  </View>
                </ScrollView>
              </KeyboardAvoidingView>
            </SafeAreaView>
          </SafeAreaProvider>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0, 20, 40, 0.45)' },
  viewport: { flexGrow: 1, justifyContent: 'center', padding: spacing.large },
  dialog: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.large,
    gap: spacing.medium,
  },
  amountRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.small,
    justifyContent: 'space-between',
  },
  selected: { backgroundColor: colors.tint, borderColor: colors.blue },
  result: {
    gap: spacing.small,
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: spacing.large,
  },
  question: { gap: spacing.small, flexDirection: 'row', flexWrap: 'wrap' },
  carChoice: {
    flexGrow: 1,
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    minWidth: 72,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.small,
  },
});
