import type { Account } from '@budget-builder/contracts';
import { Pressable, StyleSheet } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';
export function AccountOption({
  account,
  selected,
  unavailable,
  onSelect,
}: {
  account: Account;
  selected: boolean;
  unavailable: boolean;
  onSelect: () => void;
}) {
  const identifier = account.maskedIdentifier ?? 'Account number unavailable';
  const balance =
    account.availableBalanceOere === null
      ? 'Available balance unknown'
      : `Available: ${new Intl.NumberFormat('en-DK', { style: 'currency', currency: account.currency }).format(account.availableBalanceOere / 100)}`;
  const warning = account.issues.length
    ? 'Some account details are incomplete or uncertain.'
    : undefined;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={[account.name, identifier, balance, warning].filter(Boolean).join(', ')}
      accessibilityState={{ checked: selected, disabled: unavailable }}
      accessibilityHint={
        unavailable ? 'This account already has a budget.' : 'Select this account for your budget.'
      }
      disabled={unavailable}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.card,
        selected && styles.selected,
        unavailable && styles.unavailable,
        pressed && !unavailable && styles.pressed,
      ]}
    >
      <AppText variant="label">{account.name}</AppText>
      <AppText variant="small">{identifier}</AppText>
      <AppText>{balance}</AppText>
      {unavailable ? (
        <AppText variant="small">Already used by a budget</AppText>
      ) : selected ? (
        <AppText variant="label" style={styles.action}>
          Selected
        </AppText>
      ) : (
        <AppText variant="label" style={styles.action}>
          Select account
        </AppText>
      )}
      {warning ? <AppText variant="small">{warning}</AppText> : null}
    </Pressable>
  );
}
const styles = StyleSheet.create({
  card: {
    minHeight: 44,
    padding: spacing.large,
    gap: spacing.small,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
  },
  action: { color: colors.blue, marginTop: 8 },
  pressed: { backgroundColor: colors.tint },
  unavailable: { backgroundColor: colors.disabled },
  selected: { borderColor: colors.blue, backgroundColor: colors.tint },
});
