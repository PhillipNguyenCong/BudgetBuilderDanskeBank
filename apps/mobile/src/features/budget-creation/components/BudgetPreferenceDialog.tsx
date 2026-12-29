import { amountText, parseDkkInput } from '../../budget-editor';
import type { DraftEstimates, BudgetPreference } from '@budget-builder/contracts';
import { useState } from 'react';
import {
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '../../../foundation/components/AppText';
import { Button } from '../../../foundation/components/Button';
import { colors, spacing } from '../../../foundation/theme/theme';

const options = [
  ['Saving', 'Put surplus into Savings'],
  ['Balanced', 'Split surplus equally'],
  ['Spending', 'Put surplus into Fun'],
] as const;

export function BudgetPreferenceDialog({
  initial,
  initialEstimates,
  close,
  confirm,
}: {
  initial: BudgetPreference;
  initialEstimates: DraftEstimates;
  close: () => void;
  confirm: (choice: BudgetPreference, estimates: DraftEstimates) => void;
}) {
  const [choice, select] = useState(initial);
  const [expanded, toggle] = useState(Object.keys(initialEstimates).length > 0);
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(initialEstimates).map(([key, value]) => [key, amountText(value!)]),
    ),
  );
  const fields = [
    ['groceriesOere', 'Groceries'],
    ['transportationOere', 'Transportation'],
    ['extraIncomeOere', 'Confirmed extra pay'],
  ] as const;
  const estimates: DraftEstimates = {};
  let invalid = false;
  for (const [key] of fields) {
    const parsed = parseDkkInput(inputs[key] ?? '');
    if (parsed.error) invalid = true;
    if (parsed.amount !== undefined) estimates[key] = parsed.amount;
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <SafeAreaView style={styles.overlay}>
          <View style={styles.card} accessibilityViewIsModal>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.content}
              bounces={false}
            >
              <AppText variant="heading" accessibilityRole="header">
                What type of budget do you want?
              </AppText>
              <AppText>
                We start with 50% for essentials, 30% for Fun and 20% for Savings. Lower costs leave
                a surplus. Higher costs reduce savings to keep money available.
              </AppText>
              {options.map(([name, detail]) => {
                const selected = choice === name;
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="radio"
                    accessibilityLabel={name}
                    accessibilityHint={detail}
                    accessibilityState={{ checked: selected }}
                    onPress={() => select(name)}
                    style={[styles.row, selected && styles.selected]}
                  >
                    <View style={[styles.circle, selected && styles.checked]} />
                    <View style={styles.copy}>
                      <AppText variant="label">{name}</AppText>
                      <AppText variant="small">{detail}</AppText>
                    </View>
                  </Pressable>
                );
              })}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                onPress={() => toggle(!expanded)}
                style={{ minHeight: 44, justifyContent: 'center' }}
              >
                <AppText variant="label" style={{ color: colors.blue }}>
                  Monthly estimates {expanded ? '−' : '+'}
                </AppText>
              </Pressable>
              {expanded && (
                <>
                  <AppText variant="small">
                    Leave blank to use estimates. Enter 0 for no cost. Add only pay above the lowest
                    recent monthly salary that you have already received. Extra pay stays in your
                    monthly plan until you edit it.
                  </AppText>
                  {fields.map(([key, label]) => (
                    <View key={key}>
                      <AppText variant="small">{label} (DKK)</AppText>
                      <TextInput
                        accessibilityLabel={label + ' in DKK'}
                        keyboardType="decimal-pad"
                        value={inputs[key] ?? ''}
                        onChangeText={(value) =>
                          setInputs((previous) => ({ ...previous, [key]: value }))
                        }
                        style={[styles.row, { color: colors.ink, fontSize: 16, minHeight: 48 }]}
                      />
                    </View>
                  ))}
                </>
              )}
              {invalid && (
                <AppText accessibilityRole="alert">
                  Use positive amounts or zero with up to two decimals.
                </AppText>
              )}
              <AppText variant="small">
                Filling the budget replaces your draft amounts. You can edit them before saving.
              </AppText>
              <Button
                label="Fill budget"
                disabled={invalid}
                onPress={() => confirm(choice, estimates)}
              />
              <Button label="Cancel" variant="secondary" onPress={close} />
            </ScrollView>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15,22,47,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.large,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '100%',
    backgroundColor: colors.white,
    borderRadius: 24,
    overflow: 'hidden',
  },
  content: { padding: spacing.large, gap: spacing.medium },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.medium,
    borderWidth: 1,
    borderRadius: 16,
    borderColor: colors.line,
  },
  selected: { borderColor: colors.blue, backgroundColor: colors.tint },
  circle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.muted,
    backgroundColor: colors.white,
  },
  checked: { borderWidth: 6, borderColor: colors.blue },
  copy: { flex: 1, gap: spacing.small },
});
