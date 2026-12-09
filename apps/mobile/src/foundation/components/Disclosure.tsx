import { useState, type ReactNode } from 'react';
import { Pressable, View, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { dropdownEnter, dropdownExit } from '../theme/motion';
import Svg, { Path } from 'react-native-svg';
import { AppText } from './AppText';
import { spacing, colors } from '../theme/theme';
export function Disclosure({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: spacing.medium }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((current) => !current)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <AppText variant="label" style={{ color: colors.blue }}>
          {label}
        </AppText>
        <Svg accessible={false} width={16} height={16} viewBox="0 0 16 16">
          <Path
            d={open ? 'M4 10l4-4 4 4' : 'M4 6l4 4 4-4'}
            stroke={colors.blue}
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </Pressable>
      {open ? (
        <Animated.View
          entering={dropdownEnter}
          exiting={dropdownExit}
          style={{ gap: spacing.medium }}
        >
          {children}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.small },
  pressed: { opacity: 0.75 },
});
