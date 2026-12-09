import type { Budget } from '@budget-builder/contracts';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { dropdownEnter, dropdownExit } from '../../../foundation/theme/motion';
import Svg, { Path } from 'react-native-svg';
import { AppText } from '../../../foundation/components/AppText';
import { colors, spacing } from '../../../foundation/theme/theme';

export function BudgetSwitcher({
  budgets,
  selectedId,
  onSelect,
}: {
  budgets: Budget[];
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = budgets.find((budget) => budget.id === selectedId);
  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="button"
        accessibilityValue={{ text: selected?.plan.name ?? 'No budget selected' }}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <AppText variant="label" style={styles.action}>
          {selected ? 'Switch budget' : 'Choose budget'}
        </AppText>
        <Svg width={16} height={16} viewBox="0 0 16 16" accessible={false}>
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
          accessibilityRole="radiogroup"
          accessibilityLabel="Saved budgets"
          style={styles.options}
        >
          {budgets.map((budget) => {
            const current = budget.id === selectedId;
            return (
              <Pressable
                key={budget.id}
                accessibilityRole="radio"
                accessibilityLabel={budget.plan.name}
                accessibilityState={{ checked: current }}
                onPress={() => {
                  setOpen(false);
                  onSelect(budget.id);
                }}
                style={({ pressed }) => [
                  styles.option,
                  current && styles.selected,
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="label" style={styles.name}>
                  {budget.plan.name}
                </AppText>
                {current ? (
                  <Svg width={20} height={20} viewBox="0 0 20 20" accessible={false}>
                    <Path
                      d="M4.5 10l3.5 3.5 7.5-7.5"
                      stroke={colors.blue}
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      fill="none"
                    />
                  </Svg>
                ) : null}
              </Pressable>
            );
          })}
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.small },
  trigger: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.small,
    minHeight: 44,
    maxWidth: '100%',
    paddingHorizontal: spacing.medium,
    backgroundColor: colors.tint,
    borderRadius: 22,
  },
  action: { color: colors.blue },
  options: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: spacing.small,
  },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    paddingHorizontal: spacing.medium,
    paddingVertical: spacing.small,
    borderRadius: 12,
  },
  name: { flex: 1 },
  selected: { backgroundColor: colors.tint },
  pressed: { opacity: 0.75 },
});
