import type { ComponentPropsWithRef } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { easeOut } from '../theme/motion';
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<ComponentPropsWithRef<typeof Pressable>, 'style' | 'onPressIn' | 'onPressOut'> & {
  style?: StyleProp<ViewStyle>;
};

export function PressFeedback({ style, disabled, ...props }: Props) {
  const pressure = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const pressStyle = useAnimatedStyle(() => ({
    opacity: 1 - pressure.value * 0.14,
    transform: [{ scale: reduceMotion ? 1 : 1 - pressure.value * 0.025 }],
  }));
  function setPressed(pressed: boolean) {
    pressure.value = withTiming(pressed ? 1 : 0, {
      duration: pressed ? 100 : 150,
      easing: easeOut,
    });
  }
  return (
    <AnimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[style, !disabled && pressStyle]}
    />
  );
}
