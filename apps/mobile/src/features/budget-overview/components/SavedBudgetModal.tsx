import { useRef, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { BankHeader } from '../../../foundation/components/BankHeader';
import { BackHeader } from '../../../foundation/components/BackHeader';
import { colors, spacing } from '../../../foundation/theme/theme';

export function SavedBudgetModal({
  title,
  children,
  onClose,
  onRestoreFocus,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  onRestoreFocus: () => void;
  busy?: boolean;
}) {
  const heading = useRef<ComponentRef<typeof View>>(null);
  function close() {
    if (busy) return;
    onClose();
    requestAnimationFrame(onRestoreFocus);
  }
  return (
    <Modal
      testID="saved-budget-modal"
      visible
      presentationStyle="fullScreen"
      animationType="none"
      onRequestClose={close}
      onShow={() => {
        if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
      }}
    >
      <SafeAreaProvider>
        <BankHeader />
        <SafeAreaView
          edges={['left', 'right', 'bottom']}
          style={styles.root}
          accessibilityViewIsModal
        >
          <View style={styles.header}>
            <BackHeader title={title} onBack={close} headingRef={heading} disabled={busy} />
          </View>
          <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: spacing.screen, paddingVertical: spacing.medium },
  content: { paddingHorizontal: spacing.screen, gap: spacing.screen, paddingBottom: 40 },
});
