import { Easing, FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';

export const easeOut = Easing.bezier(0.23, 1, 0.32, 1);

export const dropdownEnter = FadeInUp.duration(180)
  .withInitialValues({ transform: [{ translateY: -8 }] })
  .easing(easeOut)
  .reduceMotion(ReduceMotion.System);

export const dropdownExit = FadeOutUp.duration(120)
  .easing(Easing.out(Easing.quad))
  .reduceMotion(ReduceMotion.System);
