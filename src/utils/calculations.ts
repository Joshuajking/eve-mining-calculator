import type { ShipProfile, FleetProfile, FleetStats, FleetBoost, GroupStat, MiningResult, AsteroidRow } from '../types';

// ── Per-ship yield & depletion ────────────────────────────────────────────────
//
// Two values are tracked separately:
//   yieldPerSec    — m³/sec that actually goes into cargo (determines cargo-full time)
//   depletionPerSec — m³/sec the asteroid loses (yield + residue destroyed)
//
// Turrets:  residue is modelled as a flat % reduction to effective yield
//           (simplified — treats residue as reducing what you keep)
//
// Drones:   residue uses the accurate Eve model — you keep full drone yield,
//           but the asteroid loses additional volume:
//           extra_loss = droneYield * droneResidueChance% * droneResidueVolumeMultiplier
//           So: depletionPerCycle = yield + extra_loss
//               yieldPerCycle     = yield  (cargo fill unaffected)

interface ShipRates {
  yieldPerSec:     number; // what goes in cargo
  depletionPerSec: number; // how fast the asteroid shrinks
}

function shipRates(ship: ShipProfile, boost: FleetBoost): ShipRates {
  const critFrac    = ship.critChance / 100;
  const critBonus   = ship.critBonusYield / 100;
  const critMult    = 1 + critFrac * critBonus;
  const boostActive = boost.active;

  const yieldMult = boostActive ? (1 + boost.yieldBonus / 100) : 1;

  let yieldPerSec     = 0;
  let depletionPerSec = 0;

  // ── Turrets / strip miners ──────────────────────────────────────────────────
  if (ship.turretsEnabled && ship.turretsPerShip > 0 && ship.turretCycle > 0) {
    const effectiveTurrets = ship.turretsPerShip + (boostActive ? boost.extraTurrets : 0);
    const effectiveCycle   = ship.turretCycle * (boostActive ? (1 - boost.cycleTimeReduction / 100) : 1);

    const effectiveResidue = boostActive
      ? ship.residueChance * (1 - boost.residueReduction / 100)
      : ship.residueChance;

    // Turret model: residue reduces effective yield (simplified flat reduction)
    const avgRaw       = ship.yieldPerTurret * yieldMult * critMult;
    const netPerTurret = avgRaw * (1 - effectiveResidue / 100);
    const tYield       = (netPerTurret * effectiveTurrets) / effectiveCycle;

    yieldPerSec     += tYield;
    depletionPerSec += tYield; // turrets: depletion ≈ yield in this model
  }

  // ── Mining drones ───────────────────────────────────────────────────────────
  if (ship.dronesEnabled && ship.droneCount > 0 && ship.droneCycle > 0) {
    const effectiveDrones = ship.droneCount + (boostActive ? boost.extraTurrets : 0);
    const effectiveCycle  = ship.droneCycle * (boostActive ? (1 - boost.cycleTimeReduction / 100) : 1);

    // Drones: you always get full yield; residue destroys EXTRA volume from asteroid
    const rawPerDrone   = ship.yieldPerDrone * yieldMult * critMult;
    const droneYield    = (rawPerDrone * effectiveDrones) / effectiveCycle;

    // Extra asteroid depletion from drone residue
    const residueProb   = ship.droneResidueChance / 100;
    const extraLossPerSec = droneYield * residueProb * ship.droneResidueVolumeMultiplier;

    yieldPerSec     += droneYield;
    depletionPerSec += droneYield + extraLossPerSec;
  }

  return { yieldPerSec, depletionPerSec };
}

// ── Fleet stats ───────────────────────────────────────────────────────────────

export function computeFleetStats(
  fleet: FleetProfile,
  shipProfiles: ShipProfile[]
): FleetStats {
  const profileMap = new Map(shipProfiles.map((s) => [s.id, s]));
  const boost = fleet.boost;

  let fleetYieldPerSec     = 0;
  let fleetDepletionPerSec = 0;
  const groupStats: GroupStat[] = [];
  let minCargoFull = Infinity;

  for (const entry of fleet.entries) {
    const ship = profileMap.get(entry.shipProfileId);
    if (!ship || entry.count <= 0) continue;

    const rates = shipRates(ship, boost);
    const groupYield     = rates.yieldPerSec * entry.count;
    const groupDepletion = rates.depletionPerSec * entry.count;
    const cargoFull      = rates.yieldPerSec > 0 ? ship.cargoSize / rates.yieldPerSec : Infinity;

    groupStats.push({
      shipProfileId:    ship.id,
      shipName:         ship.name,
      shipType:         ship.shipType,
      count:            entry.count,
      yieldPerSec:      groupYield,
      cargoFullTimeSec: cargoFull,
    });

    fleetYieldPerSec     += groupYield;
    fleetDepletionPerSec += groupDepletion;
    if (cargoFull < minCargoFull) minCargoFull = cargoFull;
  }

  return {
    fleetYieldPerSec,
    fleetDepletionPerSec,
    groupStats,
    cargoFullTimeSec: isFinite(minCargoFull) ? minCargoFull : 0,
    boosted: boost.active,
  };
}

// ── Mining results ────────────────────────────────────────────────────────────
// Asteroid completion time uses depletionPerSec (includes drone residue waste).
// Cargo fill time uses yieldPerSec (only what actually enters cargo).

export function computeMiningResults(
  asteroids: AsteroidRow[],
  fleet: FleetProfile,
  shipProfiles: ShipProfile[]
): MiningResult[] {
  const stats = computeFleetStats(fleet, shipProfiles);
  const totalVolume = asteroids.reduce((s, a) => s + a.volumeM3, 0);
  const rate = stats.fleetDepletionPerSec;

  return asteroids.map((asteroid) => ({
    asteroid,
    timeSeconds: rate > 0 ? asteroid.volumeM3 / rate : Infinity,
    percentOfField: totalVolume > 0 ? (asteroid.volumeM3 / totalVolume) * 100 : 0,
  }));
}

// ── Formatting ────────────────────────────────────────────────────────────────

export function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 1) return '< 1s';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatVolume(m3: number): string {
  return m3.toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' m³';
}

export function formatISK(isk: number): string {
  if (isk === 0) return '—';
  if (isk >= 1_000_000_000) return `${(isk / 1_000_000_000).toFixed(2)} B ISK`;
  if (isk >= 1_000_000)     return `${(isk / 1_000_000).toFixed(1)} M ISK`;
  return `${Math.round(isk).toLocaleString()} ISK`;
}
