module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: { '^react-native-reanimated/mock$': '<rootDir>/jest.reanimated.cjs' },
  setupFilesAfterEnv: ['<rootDir>/jest.setup.cjs'],
  testMatch: ['<rootDir>/src/**/*.test.tsx'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.test.{ts,tsx}', '!src/**/*.d.ts'],
  watchman: false,
};
