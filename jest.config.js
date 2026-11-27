module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/test-utils/jest.setup.js'],
  testPathIgnorePatterns: ['/node_modules/', '/e2e/', '/.maestro/'],
  // RN packages that ship untranspiled ESM/JSX must go through babel
  transformIgnorePatterns: [
    'node_modules/(?!(?:@react-native[^/]*|react-native[^/]*|@rneui|@dr\\.pogodin)/)',
  ],
  moduleNameMapper: {
    '\\.(ttf|otf|glb|filamat|wav|mp3|mp4|m4a)$': '<rootDir>/test-utils/issie-shared/file-stub.js',
  },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', 'App.tsx'],
};
