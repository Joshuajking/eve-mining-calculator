export interface ModuleStats {
  baseYield:         number;   // m³ per cycle (before skills/ship bonuses)
  cycleTime:         number;   // seconds
  isDrone:           boolean;
  critChance:        number;   // % base crit chance (0 if no crit mechanic)
  critBonusYield:    number;   // % bonus yield on crit (e.g. 288 = +288% extra)
  baseResidueChance: number;   // % residue chance when using T1 crystal (0 for non-modulated)
  canLoadCrystal:    boolean;  // true for Modulated Strip Miners — crystal tier affects residue
  notes?:            string;
}

// Keyed by lowercase module name for fuzzy lookup
const MODULES: Record<string, ModuleStats> = {
  // ── Strip Miners (no crystal slot, no residue) ────────────────────────────
  'strip miner i': {
    baseYield: 150, cycleTime: 45, isDrone: false,
    critChance: 5, critBonusYield: 288,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'strip miner ii': {
    baseYield: 180, cycleTime: 45, isDrone: false,
    critChance: 5, critBonusYield: 288,
    baseResidueChance: 0, canLoadCrystal: false,
  },

  // ── Modulated Strip Miners (crystal slot — residue depends on crystal tier) ─
  // baseResidueChance = T1 crystal default; T2 crystal overrides to 0%
  'modulated strip miner i': {
    baseYield: 100, cycleTime: 45, isDrone: false,
    critChance: 5, critBonusYield: 288,
    baseResidueChance: 27.2, canLoadCrystal: true,
    notes: 'T1 crystal = 27.2% residue; T2 crystal = 0%',
  },
  'modulated strip miner ii': {
    baseYield: 120, cycleTime: 45, isDrone: false,
    critChance: 5, critBonusYield: 288,
    baseResidueChance: 27.2, canLoadCrystal: true,
    notes: 'T1 crystal = 27.2% residue; T2 crystal = 0%',
  },

  // ── Mining Lasers (no crit, no residue) ───────────────────────────────────
  'miner i': {
    baseYield: 40, cycleTime: 60, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'miner ii': {
    baseYield: 60, cycleTime: 60, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'mining laser i': {
    baseYield: 40, cycleTime: 60, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'mining laser ii': {
    baseYield: 60, cycleTime: 60, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'deep core miner i': {
    baseYield: 50, cycleTime: 60, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'mercoxit only',
  },
  'deep core miner ii': {
    baseYield: 80, cycleTime: 60, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'mercoxit only',
  },

  // ── Ice Harvesters ────────────────────────────────────────────────────────
  // Crit mechanic: 1% base chance, +200% bonus yield on crit (same across all variants)
  'ice harvester i': {
    baseYield: 1000, cycleTime: 240, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'ice blocks',
  },
  'ice harvester ii': {
    baseYield: 1000, cycleTime: 200, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 34, canLoadCrystal: false,
    notes: 'ice blocks, 34% inherent residue chance',
  },
  'modulated ice harvester ii': {
    baseYield: 1000, cycleTime: 250, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 27.2, canLoadCrystal: true,
    notes: 'ice blocks, crystal slot; T2 crystal = 0% residue',
  },
  'ore ice harvester': {
    baseYield: 1000, cycleTime: 200, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'ORE faction ice harvester, no residue',
  },

  // ── Ice Mining Lasers (frigate-sized ice modules for Endurance / Perseverance) ──
  // 1 block per cycle; cycle time reduced by Ice Harvesting skill and hull bonuses.
  // Crit: 1% base chance, 200% bonus yield (lower chance than strip miners but same bonus structure).
  'ice mining laser i': {
    baseYield: 1000, cycleTime: 360, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'frigate/destroyer ice module, Expedition Frigate + Perseverance only',
  },
  'ice mining laser ii': {
    baseYield: 1000, cycleTime: 300, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 34, canLoadCrystal: false,
    notes: 'frigate/destroyer ice module T2, 34% inherent residue',
  },
  'ore ice mining laser': {
    baseYield: 1000, cycleTime: 300, isDrone: false,
    critChance: 1, critBonusYield: 200,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'ORE faction frigate/destroyer ice module, no residue',
  },

  // ── Gas Cloud Scoops ─────────────────────────────────────────────────────
  // Cycle time reduced by Gas Cloud Harvesting skill (-5%/level), applied at calc time.
  // No yield skill bonus (Mining/Astrogeology don't affect gas).
  'gas cloud scoop i': {
    baseYield: 250, cycleTime: 30, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'gas only',
  },
  'gas cloud scoop ii': {
    baseYield: 500, cycleTime: 30, isDrone: false,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'gas only',
  },

  // ── Mining Drones ─────────────────────────────────────────────────────────
  'mining drone i': {
    baseYield: 25, cycleTime: 60, isDrone: true,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'mining drone ii': {
    baseYield: 35, cycleTime: 60, isDrone: true,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'augmented mining drone': {
    baseYield: 60, cycleTime: 60, isDrone: true,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
  'harvester mining drone': {
    baseYield: 90, cycleTime: 90, isDrone: true,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
    notes: 'slow but high yield',
  },
  'tech i mining drone': {
    baseYield: 25, cycleTime: 60, isDrone: true,
    critChance: 0, critBonusYield: 0,
    baseResidueChance: 0, canLoadCrystal: false,
  },
};

export function lookupModule(name: string): ModuleStats | null {
  const key = name.toLowerCase().trim();
  if (MODULES[key]) return MODULES[key];

  const beforeComma = key.split(',')[0].trim();
  if (MODULES[beforeComma]) return MODULES[beforeComma];

  for (const [k, v] of Object.entries(MODULES)) {
    if (k.includes(beforeComma) || beforeComma.includes(k)) return v;
  }

  return null;
}

export function getAllModules(): Array<{ name: string } & ModuleStats> {
  return Object.entries(MODULES).map(([name, stats]) => ({ name, ...stats }));
}

/**
 * Returns residue chance % given a module and the loaded crystal name.
 * If the crystal name contains "II" (T2 crystal), residue is 0%.
 * If no crystal (empty string) and module canLoadCrystal, uses T1 default.
 */
export function resolveResidueChance(stats: ModuleStats, chargeName: string): number {
  // Modules without a crystal slot have inherent (fixed) residue — return it directly.
  if (!stats.canLoadCrystal) return stats.baseResidueChance;
  // Crystal-slot modules: T2 crystal suppresses residue to 0%.
  const isT2 = /\bii\b/i.test(chargeName) || /\b2\b/.test(chargeName);
  return isT2 ? 0 : stats.baseResidueChance;
}
