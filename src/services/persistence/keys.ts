export const STORAGE_VERSION = 1;

export const MANAGED_STORAGE_KEYS = [
  'emc_ship_profiles',
  'emc_fleet_profiles',
  'emc_active_fleet_id',
  'emc_esi_characters',
  'emc_esi_skills_map',
  'emc_esi_active_char_id',
  'emc_char_assignments',
  'emc_char_implants',
  'emc_char_boosters',
  'emc_theory_chars',
  'emc_theory_booster',
  'emc_scan_text',
  'emc_active_tab',
  'emc_overview_mode',
  'emc_market_prices',
] as const;

export type ManagedStorageKey = (typeof MANAGED_STORAGE_KEYS)[number];

export interface PersistedStorageState {
  version: number;
  storage: Partial<Record<ManagedStorageKey, string>>;
}
