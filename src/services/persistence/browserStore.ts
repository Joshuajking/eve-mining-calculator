import { MANAGED_STORAGE_KEYS, STORAGE_VERSION, type ManagedStorageKey, type PersistedStorageState } from './keys';

const API_STATE_URL = '/api/state';
const MANAGED_KEY_SET = new Set<string>(MANAGED_STORAGE_KEYS);
const cache = new Map<ManagedStorageKey, string>();
let hydrated = false;
let persistTimer: number | null = null;
let inFlightPersist: Promise<void> | null = null;

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function readLocal(key: ManagedStorageKey): string | null {
  if (!hasWindow()) return null;
  return window.localStorage.getItem(key);
}

function writeLocal(key: ManagedStorageKey, value: string): void {
  if (!hasWindow()) return;
  window.localStorage.setItem(key, value);
}

function deleteLocal(key: ManagedStorageKey): void {
  if (!hasWindow()) return;
  window.localStorage.removeItem(key);
}

function currentState(): PersistedStorageState {
  return {
    version: STORAGE_VERSION,
    storage: Object.fromEntries(cache.entries()),
  };
}

function schedulePersist(immediate = false): void {
  if (!hasWindow() || !hydrated) return;
  if (persistTimer !== null) window.clearTimeout(persistTimer);
  const delay = immediate ? 0 : 250;
  persistTimer = window.setTimeout(() => {
    persistTimer = null;
    inFlightPersist = fetch(API_STATE_URL, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(currentState()),
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`State save failed: ${response.status}`);
        }
      })
      .catch((error) => {
        console.warn('Persistent state save failed:', error);
      })
      .finally(() => {
        inFlightPersist = null;
      });
  }, delay);
}

function syncFromStorageMap(storage: Partial<Record<ManagedStorageKey, string>>): void {
  for (const key of MANAGED_STORAGE_KEYS) {
    const value = storage[key];
    if (typeof value === 'string') {
      cache.set(key, value);
      writeLocal(key, value);
    } else {
      cache.delete(key);
      deleteLocal(key);
    }
  }
}

function collectLocalManagedState(): Partial<Record<ManagedStorageKey, string>> {
  const storage: Partial<Record<ManagedStorageKey, string>> = {};
  for (const key of MANAGED_STORAGE_KEYS) {
    const value = readLocal(key);
    if (value !== null) {
      cache.set(key, value);
      storage[key] = value;
    }
  }
  return storage;
}

export async function hydrateBrowserStore(): Promise<void> {
  if (hydrated || !hasWindow()) {
    hydrated = true;
    return;
  }

  const localState = collectLocalManagedState();

  try {
    const response = await fetch(API_STATE_URL, { method: 'GET' });
    if (!response.ok) {
      throw new Error(`State bootstrap failed: ${response.status}`);
    }
    const remoteState = (await response.json()) as PersistedStorageState;
    const remoteEntries = Object.keys(remoteState.storage ?? {}).length;
    if (remoteState.version === STORAGE_VERSION && remoteEntries > 0) {
      syncFromStorageMap(remoteState.storage);
      hydrated = true;
      return;
    }
    if (Object.keys(localState).length > 0) {
      hydrated = true;
      schedulePersist(true);
      return;
    }
  } catch (error) {
    console.warn('Persistent state bootstrap failed, using browser-local cache:', error);
  }

  hydrated = true;
}

export async function flushBrowserStore(): Promise<void> {
  if (persistTimer !== null && hasWindow()) {
    window.clearTimeout(persistTimer);
    persistTimer = null;
    schedulePersist(true);
  }
  await inFlightPersist;
}

export const browserStore = {
  getItem(key: string): string | null {
    if (MANAGED_KEY_SET.has(key)) {
      return cache.get(key as ManagedStorageKey) ?? null;
    }
    if (!hasWindow()) return null;
    return window.localStorage.getItem(key);
  },

  setItem(key: string, value: string): void {
    if (MANAGED_KEY_SET.has(key)) {
      const typedKey = key as ManagedStorageKey;
      cache.set(typedKey, value);
      writeLocal(typedKey, value);
      schedulePersist();
      return;
    }
    if (hasWindow()) window.localStorage.setItem(key, value);
  },

  removeItem(key: string): void {
    if (MANAGED_KEY_SET.has(key)) {
      const typedKey = key as ManagedStorageKey;
      cache.delete(typedKey);
      deleteLocal(typedKey);
      schedulePersist();
      return;
    }
    if (hasWindow()) window.localStorage.removeItem(key);
  },
};
