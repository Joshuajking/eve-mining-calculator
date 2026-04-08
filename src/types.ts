// ── Ship Profile ─────────────────────────────────────────────────────────────
// A reusable single-ship configuration. Turrets and drones are independent
// sections with their own cycle times and per-ship toggles.

export interface ShipProfile {
  id: string;
  name: string;           // e.g. "My Hulk", "Orca w/ T2 Drones"
  shipType: string;       // e.g. "Hulk", "Orca", "Venture"
  cargoSize: number;      // m³ per ship
  residueChance: number;  // % — applies to both turrets & drones
  critChance: number;     // %
  critBonusYield: number; // % (e.g. 288 = +288% on crit)

  // Turrets / strip miners
  turretsEnabled: boolean;
  turretsPerShip: number;
  yieldPerTurret: number; // m³ per turret per cycle
  turretCycle: number;    // seconds

  // Mining drones (per-ship toggle)
  dronesEnabled: boolean;
  droneCount: number;
  yieldPerDrone: number;  // m³ per drone per cycle
  droneCycle: number;     // seconds (typically 60s)
}

// ── Fleet ─────────────────────────────────────────────────────────────────────

export interface FleetEntry {
  shipProfileId: string;
  count: number;
}

export interface FleetBoost {
  active: boolean;
  cycleTimeReduction: number; // % — reduces all cycle times (turrets + drones)
  yieldBonus: number;         // % — multiplies raw yield per turret/drone
  extraTurrets: number;       // additional turrets AND drones added per ship
  residueReduction: number;   // % — residueChance × (1 - residueReduction/100)
}

export interface FleetProfile {
  id: string;
  name: string;
  entries: FleetEntry[];
  boost: FleetBoost;
}

// ── Computed results ──────────────────────────────────────────────────────────

export interface GroupStat {
  shipProfileId: string;
  shipName: string;
  shipType: string;
  count: number;
  yieldPerSec: number;
  cargoFullTimeSec: number;
}

export interface FleetStats {
  fleetYieldPerSec: number;
  groupStats: GroupStat[];
  cargoFullTimeSec: number; // minimum (fastest-filling ship)
  boosted: boolean;
}

export interface AsteroidRow {
  id: string;
  oreName: string;
  quantity: number;
  volumeM3: number;
  priceISK: number;
  distanceKm: number;
}

export interface MiningResult {
  asteroid: AsteroidRow;
  timeSeconds: number;
  percentOfField: number;
}
