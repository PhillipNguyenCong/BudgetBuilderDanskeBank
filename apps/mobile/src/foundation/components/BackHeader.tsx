import type { ComponentRef, RefObject } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../theme/theme';
import { AppText } from './AppText';
import { BackButton } from './BackButton';

export function BackHeader({
  title,
  onBack,
  headingRef,
  disabled = false,
}: {
  title: string;
  onBack: () => void;
  headingRef?: RefObject<ComponentRef<typeof View> | null>;
  disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <BackButton onPress={onBack} disabled={disabled} />
      <View
        ref={headingRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={title}
        style={styles.title}
      >
        <AppText variant="heading">{title}</AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  title: { flex: 1 },
});
