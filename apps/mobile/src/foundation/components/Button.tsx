import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { AppText } from './AppText';
import { colors, spacing } from '../theme/theme';
type Props = {
  ref?: Ref<ComponentRef<typeof Pressable>>;
  label: string;
  maxFontSizeMultiplier?: number;
  disabled?: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
  variant?: 'primary' | 'secondary';
};
export function Button({
  ref,
  label,
  maxFontSizeMultiplier,
  disabled = false,
  onPress,
  accessibilityHint,
  variant = 'primary',
}: Props) {
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'secondary' && styles.secondary,
        disabled && styles.disabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <AppText
        variant="label"
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[
          styles.label,
          variant === 'secondary' && styles.secondaryLabel,
          disabled && styles.disabledLabel,
        ]}
      >
        {label}
      </AppText>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 56,
    minWidth: 44,
    borderRadius: 28,
    backgroundColor: colors.blue,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.medium,
  },
  disabled: { backgroundColor: colors.disabled },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  label: { color: colors.white, textAlign: 'center', fontWeight: '700' },
  disabledLabel: { color: colors.muted },
  secondary: { backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.blue },
  secondaryLabel: { color: colors.blue },
});
