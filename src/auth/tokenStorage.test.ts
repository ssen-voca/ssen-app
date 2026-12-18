import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { TOKENS_KEY, clearTokens, loadTokens, saveTokens } from './tokenStorage';

jest.mock('expo-secure-store', () => {
  const mockItems = new Map<string, string>();
  return {
    mockItems,
    getItemAsync: jest.fn(async (key: string) => (mockItems.has(key) ? mockItems.get(key)! : null)),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      mockItems.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      mockItems.delete(key);
    }),
  };
});

const secureItems = (SecureStore as unknown as { mockItems: Map<string, string> }).mockItems;
const originalOS = Platform.OS;

function onPlatform(os: typeof Platform.OS) {
  Object.defineProperty(Platform, 'OS', { configurable: true, get: () => os });
}

beforeEach(async () => {
  jest.restoreAllMocks();
  secureItems.clear();
  await AsyncStorage.clear();
});

afterAll(() => onPlatform(originalOS));

describe.each(['web', 'ios', 'android'] as const)('tokenStorage on %s', (os) => {
  const write = (raw: string) => (os === 'web' ? AsyncStorage.setItem(TOKENS_KEY, raw) : SecureStore.setItemAsync(TOKENS_KEY, raw));

  beforeEach(() => onPlatform(os));

  it('round-trips tokens under the versioned key', async () => {
    expect(TOKENS_KEY).toBe('ssen-auth-v1');
    await saveTokens({ accessToken: 'a', refreshToken: 'r' });
    expect(await loadTokens()).toEqual({ accessToken: 'a', refreshToken: 'r' });
    await clearTokens();
    expect(await loadTokens()).toBeNull();
  });

  it('returns null when nothing is stored', async () => {
    expect(await loadTokens()).toBeNull();
  });

  it.each(['not json', '{}', '[]', 'null', '{"accessToken":"a"}', '{"accessToken":1,"refreshToken":"r"}', '{"accessToken":"","refreshToken":"r"}'])(
    'returns null for garbage %s',
    async (raw) => {
      await write(raw);
      expect(await loadTokens()).toBeNull();
    },
  );
});

describe('where tokens live', () => {
  it('keeps tokens only in the secure store on the app, never in plain AsyncStorage', async () => {
    onPlatform('ios');
    await saveTokens({ accessToken: 'a', refreshToken: 'r' });

    expect(secureItems.get(TOKENS_KEY)).toBe(JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    expect(await AsyncStorage.getItem(TOKENS_KEY)).toBeNull();
  });

  it('keeps using browser storage on the web, never the secure store', async () => {
    onPlatform('web');
    await saveTokens({ accessToken: 'a', refreshToken: 'r' });

    expect(await AsyncStorage.getItem(TOKENS_KEY)).toBe(JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    expect(secureItems.has(TOKENS_KEY)).toBe(false);
  });
});

describe('storage failures', () => {
  const boom = new Error('blocked');

  it('never rejects when browser storage throws on the web', async () => {
    onPlatform('web');
    jest.spyOn(AsyncStorage, 'getItem').mockRejectedValue(boom);
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValue(boom);
    jest.spyOn(AsyncStorage, 'removeItem').mockRejectedValue(boom);
    await expect(loadTokens()).resolves.toBeNull();
    await expect(saveTokens({ accessToken: 'a', refreshToken: 'r' })).resolves.toBe(false);
    await expect(clearTokens()).resolves.toBeUndefined();
  });

  it('never rejects when the secure store throws on the app', async () => {
    onPlatform('ios');
    jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(boom);
    jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(boom);
    jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(boom);
    await expect(loadTokens()).resolves.toBeNull();
    await expect(saveTokens({ accessToken: 'a', refreshToken: 'r' })).resolves.toBe(false);
    await expect(clearTokens()).resolves.toBeUndefined();
  });
});
