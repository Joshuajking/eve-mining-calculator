import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MANAGED_STORAGE_KEYS, PROFILE_EXPORT_KEYS, STORAGE_VERSION } from './persistenceKeys.mjs';

const MANAGED_KEY_SET = new Set(MANAGED_STORAGE_KEYS);
const PROFILE_KEY_SET = new Set(PROFILE_EXPORT_KEYS);

function defaultState() {
  return { version: STORAGE_VERSION, storage: {} };
}

function parseState(raw) {
  if (!raw) return defaultState();
  const parsed = JSON.parse(raw);
  validateState(parsed);
  return parsed;
}

function validateStorageMap(storage) {
  if (!storage || typeof storage !== 'object' || Array.isArray(storage)) {
    throw new Error('State storage must be an object.');
  }
  for (const [key, value] of Object.entries(storage)) {
    if (!MANAGED_KEY_SET.has(key)) {
      throw new Error(`Unsupported storage key: ${key}`);
    }
    if (typeof value !== 'string') {
      throw new Error(`Storage value for ${key} must be a string.`);
    }
  }
}

export function validateState(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error('State document must be an object.');
  }
  if (state.version !== STORAGE_VERSION) {
    throw new Error(`Unsupported state version: ${state.version}`);
  }
  validateStorageMap(state.storage ?? {});
}

export function createPersistenceStore(dbPath) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      document TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT
  `);

  const selectStmt = db.prepare('SELECT document FROM app_state WHERE id = 1');
  const upsertStmt = db.prepare(`
    INSERT INTO app_state (id, document, updated_at)
    VALUES (1, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(id) DO UPDATE SET
      document = excluded.document,
      updated_at = CURRENT_TIMESTAMP
  `);

  function getState() {
    const row = selectStmt.get();
    return parseState(row?.document);
  }

  function putState(state) {
    validateState(state);
    upsertStmt.run(JSON.stringify(state));
    return state;
  }

  function exportProfiles() {
    const state = getState();
    const storage = {};
    for (const [key, value] of Object.entries(state.storage)) {
      if (PROFILE_KEY_SET.has(key)) storage[key] = value;
    }
    return {
      version: STORAGE_VERSION,
      exportedAt: new Date().toISOString(),
      storage,
    };
  }

  function importProfiles(payload) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Import payload must be an object.');
    }
    if (payload.version !== STORAGE_VERSION) {
      throw new Error(`Unsupported import version: ${payload.version}`);
    }
    const incoming = payload.storage ?? {};
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      throw new Error('Import storage must be an object.');
    }
    for (const [key, value] of Object.entries(incoming)) {
      if (!PROFILE_KEY_SET.has(key)) {
        throw new Error(`Unsupported import key: ${key}`);
      }
      if (typeof value !== 'string') {
        throw new Error(`Import value for ${key} must be a string.`);
      }
    }

    const current = getState();
    const nextStorage = { ...current.storage };
    for (const key of PROFILE_EXPORT_KEYS) {
      delete nextStorage[key];
    }
    for (const [key, value] of Object.entries(incoming)) {
      nextStorage[key] = value;
    }
    return putState({ version: STORAGE_VERSION, storage: nextStorage });
  }

  return { getState, putState, exportProfiles, importProfiles };
}
