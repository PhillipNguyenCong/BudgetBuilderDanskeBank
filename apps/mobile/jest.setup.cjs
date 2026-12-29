jest.mock('react-native-safe-area-context', () => {
  return require('react-native-safe-area-context/jest/mock').default;
});

jest.mock('react-native-reanimated', () => require('./jest.reanimated.cjs'));

// Install Worklets’ Jest frame scheduler before UI tests queue focus callbacks.
require('react-native-worklets/src/mock');
