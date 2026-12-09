import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { AppText } from '../../../foundation/components/AppText';
import { spacing } from '../../../foundation/theme/theme';

export function DeleteBudgetAction({
  name,
  onDelete,
}: {
  name: string;
  onDelete: () => Promise<void>;
}) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function remove() {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setFailed(false);
    try {
      await onDelete();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  function confirm() {
    Alert.alert(
      'Delete budget?',
      `“${name}” and its saved budget settings will be permanently deleted. You can still use the bank account and its transactions.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete budget', style: 'destructive', onPress: () => void remove() },
      ],
    );
  }

  return (
    <>
      {failed ? (
        <AppText accessibilityRole="alert">Could not confirm deletion. You can try again.</AppText>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: pending, busy: pending }}
        disabled={pending}
        onPress={confirm}
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
      >
        <AppText variant="label" style={styles.label}>
          {pending ? 'Deleting budget…' : 'Delete budget'}
        </AppText>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  action: { minHeight: 44, alignItems: 'center', justifyContent: 'center', padding: spacing.small },
  label: { color: '#A92C38', textAlign: 'center' },
  pressed: { opacity: 0.75 },
});
