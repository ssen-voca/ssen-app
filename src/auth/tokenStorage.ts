import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { Tokens } from '../api/auth';

export const TOKENS_KEY = 'ssen-auth-v1';

type Backend = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

// 앱(iOS·Android)은 기기 보안 저장소(iOS Keychain, Android Keystore)에, 웹은 브라우저 저장소(AsyncStorage)에 둔다.
const secureStore: Backend = {
  get: (key) => SecureStore.getItemAsync(key),
  set: (key, value) => SecureStore.setItemAsync(key, value),
  remove: (key) => SecureStore.deleteItemAsync(key),
};

const browserStore: Backend = {
  get: (key) => AsyncStorage.getItem(key),
  set: (key, value) => AsyncStorage.setItem(key, value),
  remove: (key) => AsyncStorage.removeItem(key),
};

function store(): Backend {
  return Platform.OS === 'web' ? browserStore : secureStore;
}

export async function loadTokens(): Promise<Tokens | null> {
  try {
    const raw = await store().get(TOKENS_KEY);
    if (raw == null) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object') return null;
    const { accessToken, refreshToken } = value as Record<string, unknown>;
    if (typeof accessToken !== 'string' || accessToken === '' || typeof refreshToken !== 'string' || refreshToken === '') return null;
    return { accessToken, refreshToken };
  } catch {
    return null;
  }
}

export async function saveTokens(tokens: Tokens): Promise<boolean> {
  try {
    await store().set(TOKENS_KEY, JSON.stringify(tokens));
    return true;
  } catch {
    // 저장이 막혀도 이번 세션은 메모리 토큰으로 계속 쓴다.
    return false;
  }
}

export async function clearTokens(): Promise<void> {
  try {
    await store().remove(TOKENS_KEY);
  } catch {
    // 지울 수 없어도 메모리 토큰은 이미 비워졌다.
  }
}
