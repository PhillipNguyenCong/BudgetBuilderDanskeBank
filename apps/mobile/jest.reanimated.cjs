// Keep UI tests on the JS side of the native animation boundary.
module.exports = (() => {
  const { useRef } = require('react');
  const { Easing, View } = require('react-native');
  const transition = () => ({
    withInitialValues() {
      return this;
    },
    easing() {
      return this;
    },
    reduceMotion() {
      return this;
    },
  });
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component) => component },
    Easing,
    FadeInUp: { duration: transition },
    FadeOutUp: { duration: transition },
    ReduceMotion: { System: 'system' },
    useAnimatedStyle: (read) => read(),
    useReducedMotion: () => true,
    useSharedValue: (value) => useRef({ value }).current,
    withTiming: (value) => value,
  };
})();
