export interface FleetProfile {
  id: string;
  name: string;
  shipType: string;
  numShips: number;
  yieldPerTurret: number;    // m³ per turret per cycle
  cycleDuration: number;     // seconds
  turretsPerShip: number;
  cargoSize: number;         // m³ per ship
  residueChance: number;     // percentage 0-100
  critChance: number;        // percentage 0-100
  critBonusYield: number;    // percentage (e.g. 288 means +288%)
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

export interface FleetStats {
  netYieldPerTurret: number;     // m³/turret/cycle after residue & crit
  netYieldPerShipCycle: number;  // m³/ship/cycle
  fleetYieldPerCycle: number;    // m³/cycle total fleet
  fleetYieldPerSec: number;      // m³/sec total fleet
  cargoFullCycles: number;       // cycles until one ship's cargo is full
  cargoFullTimeSec: number;      // seconds until cargo full
}
