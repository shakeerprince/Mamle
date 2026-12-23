import { MMKV } from 'react-native-mmkv';
import { StateStorage } from 'zustand/middleware';

const memoryFallback = new Map<string, string>();
let mmkvInstance: MMKV | null = null;
let initAttempted = false;

function getMMKV(): MMKV | null {
  if (!initAttempted) {
    initAttempted = true;
    try {
      mmkvInstance = new MMKV({ id: 'mamle-storage' });
    } catch (error) {
      console.warn('[Storage] MMKV unavailable, using memory fallback:', error);
      mmkvInstance = null;
    }
  }
  return mmkvInstance;
}

/**
 * Zustand StateStorage adapter for MMKV with safe fallback.
 */
export const mmkvStorage: StateStorage = {
  getItem: (name: string): string | null => {
    const store = getMMKV();
    if (store) {
      return store.getString(name) ?? null;
    }
    return memoryFallback.get(name) ?? null;
  },
  setItem: (name: string, value: string): void => {
    const store = getMMKV();
    if (store) {
      store.set(name, value);
    } else {
      memoryFallback.set(name, value);
    }
  },
  removeItem: (name: string): void => {
    const store = getMMKV();
    if (store) {
      store.delete(name);
    } else {
      memoryFallback.delete(name);
    }
  },
};
