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
  yieldPerTurret: number;      // m³ per turret per cycle (may include skill bonuses)
  baseTurretYield?: number;    // raw module yield before skills — if set, skills are applied at calc time
  turretCycle: number;         // seconds
  turretModuleName?: string;   // e.g. "Modulated Strip Miner II"

  // Mining drones (per-ship toggle)
  dronesEnabled: boolean;
  droneCount: number;
  yieldPerDrone: number;              // m³ per drone per cycle (may include skill bonuses)
  baseDroneYield?: number;            // raw drone yield before skills — if set, skills applied at calc time
  droneCycle: number;                 // seconds (typically 60s)
  droneModuleName?: string;           // e.g. "Augmented Mining Drone"
  droneResidueChance: number;         // % probability residue occurs per cycle (0–100)
  droneResidueVolumeMultiplier: number; // extra ore destroyed from asteroid when residue fires
                                       // e.g. 0.15 = 15% of drone yield is also destroyed
}

// ── Fleet ─────────────────────────────────────────────────────────────────────

export interface FleetEntry {
  shipProfileId: string;
  count: number;
  charId?: number;   // optional: links this entry to a specific character pilot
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

// ── Character fits ────────────────────────────────────────────────────────────
// A saved EFT fit imported for a specific character.
// The ship profile is pre-calculated with that character's skills and stored
// as a full ShipProfile; this record keeps the original EFT text for reference.

export interface CharacterFit {
  id: string;
  name: string;          // e.g. "Aldric's Hulk"
  shipType: string;      // ship hull name
  eftText: string;       // original pasted EFT text
  shipProfileId: string; // ID of the ShipProfile created from this fit
  createdAt: number;     // ms timestamp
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
  fleetYieldPerSec: number;      // m³/sec into cargo (for cargo-full time)
  fleetDepletionPerSec: number;  // m³/sec asteroid loses (yield + drone residue waste)
  groupStats: GroupStat[];
  cargoFullTimeSec: number;      // fastest-filling ship in fleet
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
