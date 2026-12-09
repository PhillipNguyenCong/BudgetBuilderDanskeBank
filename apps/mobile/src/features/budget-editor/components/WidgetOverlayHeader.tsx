import { type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { BackHeader } from '../../../foundation/components/BackHeader';
import { spacing } from '../../../foundation/theme/theme';

export function WidgetOverlayHeader({
  name,
  heading,
  onClose,
}: {
  name: string;
  heading: React.RefObject<ComponentRef<typeof View> | null>;
  onClose: () => void;
}) {
  return (
    <View style={styles.header}>
      <BackHeader title={name} onBack={onClose} headingRef={heading} />
    </View>
  );
}
const styles = StyleSheet.create({
  header: {
    paddingHorizontal: spacing.screen,
    paddingVertical: spacing.medium,
    gap: spacing.small,
  },
});
