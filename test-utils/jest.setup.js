/**
 * Global Jest mocks for IssieDice. The mocks themselves live in
 * test-utils/issie-shared/ (copied from issie-shared/testing/jest, keep in sync).
 */
jest.mock('react-native-mmkv', () => require('./issie-shared/mmkv'));
jest.mock('@dr.pogodin/react-native-fs', () => require('./issie-shared/fs').createFsMock());
require('./issie-shared/native-modules').mockCommonNativeModules(jest);
