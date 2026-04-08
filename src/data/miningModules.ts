export interface ModuleStats {
  baseYield: number;   // m³ per cycle (before skills/ship bonuses)
  cycleTime: number;   // seconds
  isDrone:   boolean;
  notes?:    string;
}

// Keyed by lowercase module name for fuzzy lookup
// Names match what Eve's EFT export produces
const MODULES: Record<string, ModuleStats> = {
  // ── Strip Miners ──────────────────────────────────────────────────────────
  'strip miner i':              { baseYield: 150, cycleTime: 45,  isDrone: false },
  'strip miner ii':             { baseYield: 180, cycleTime: 45,  isDrone: false },
  'modulated strip miner i':    { baseYield: 100, cycleTime: 45,  isDrone: false, notes: 'crystal slot' },
  'modulated strip miner ii':   { baseYield: 120, cycleTime: 45,  isDrone: false, notes: 'crystal slot' },

  // ── Mining Lasers ─────────────────────────────────────────────────────────
  'miner i':                    { baseYield: 40,  cycleTime: 60,  isDrone: false },
  'miner ii':                   { baseYield: 60,  cycleTime: 60,  isDrone: false },
  'mining laser i':             { baseYield: 40,  cycleTime: 60,  isDrone: false },
  'mining laser ii':            { baseYield: 60,  cycleTime: 60,  isDrone: false },
  'deep core miner i':          { baseYield: 50,  cycleTime: 60,  isDrone: false, notes: 'mercoxit only' },
  'deep core miner ii':         { baseYield: 80,  cycleTime: 60,  isDrone: false, notes: 'mercoxit only' },

  // ── Ice Harvesters ────────────────────────────────────────────────────────
  'ice harvester i':            { baseYield: 1000, cycleTime: 350, isDrone: false, notes: 'ice blocks' },
  'ice harvester ii':           { baseYield: 1000, cycleTime: 300, isDrone: false, notes: 'ice blocks' },
  'modulated ice harvester ii': { baseYield: 1000, cycleTime: 250, isDrone: false, notes: 'ice blocks, crystal slot' },

  // ── Mining Drones ─────────────────────────────────────────────────────────
  'mining drone i':             { baseYield: 25,  cycleTime: 60,  isDrone: true  },
  'mining drone ii':            { baseYield: 35,  cycleTime: 60,  isDrone: true  },
  'augmented mining drone':     { baseYield: 60,  cycleTime: 60,  isDrone: true  },
  'harvester mining drone':     { baseYield: 90,  cycleTime: 90,  isDrone: true,  notes: 'slow but high yield' },
  'tech i mining drone':        { baseYield: 25,  cycleTime: 60,  isDrone: true  },
};

export function lookupModule(name: string): ModuleStats | null {
  // Exact match first
  const key = name.toLowerCase().trim();
  if (MODULES[key]) return MODULES[key];

  // Strip charge suffix (e.g. "Modulated Strip Miner II, Bistot Mining Crystal II")
  const beforeComma = key.split(',')[0].trim();
  if (MODULES[beforeComma]) return MODULES[beforeComma];

  // Partial match — find first key that contains the search term
  for (const [k, v] of Object.entries(MODULES)) {
    if (k.includes(beforeComma) || beforeComma.includes(k)) return v;
  }

  return null;
}

export function getAllModules(): Array<{ name: string } & ModuleStats> {
  return Object.entries(MODULES).map(([name, stats]) => ({ name, ...stats }));
}
