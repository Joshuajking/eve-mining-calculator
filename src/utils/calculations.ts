import type { ShipProfile, FleetProfile, FleetStats, FleetBoost, GroupStat, MiningResult, AsteroidRow } from '../types';

// ── Per-ship yield calculation ────────────────────────────────────────────────

function shipYieldPerSec(ship: ShipProfile, boost: FleetBoost): number {
  const critFrac    = ship.critChance / 100;
  const critBonus   = ship.critBonusYield / 100;
  const boostActive = boost.active;

  const effectiveResidue = boostActive
    ? ship.residueChance * (1 - boost.residueReduction / 100)
    : ship.residueChance;
  const residueFrac = effectiveResidue / 100;

  const yieldMult = boostActive ? (1 + boost.yieldBonus / 100) : 1;

  let total = 0;

  // Turrets / strip miners
  if (ship.turretsEnabled && ship.turretsPerShip > 0 && ship.turretCycle > 0) {
    const effectiveTurrets = ship.turretsPerShip + (boostActive ? boost.extraTurrets : 0);
    const effectiveCycle   = ship.turretCycle * (boostActive ? (1 - boost.cycleTimeReduction / 100) : 1);
    const avgRaw = ship.yieldPerTurret * yieldMult * (1 + critFrac * critBonus);
    const net    = avgRaw * (1 - residueFrac);
    total += (net * effectiveTurrets) / effectiveCycle;
  }

  // Mining drones
  if (ship.dronesEnabled && ship.droneCount > 0 && ship.droneCycle > 0) {
    const effectiveDrones = ship.droneCount + (boostActive ? boost.extraTurrets : 0);
    const effectiveCycle  = ship.droneCycle * (boostActive ? (1 - boost.cycleTimeReduction / 100) : 1);
    const avgRaw = ship.yieldPerDrone * yieldMult * (1 + critFrac * critBonus);
    const net    = avgRaw * (1 - residueFrac);
    total += (net * effectiveDrones) / effectiveCycle;
  }

  return total;
}

function cargoFullSec(ship: ShipProfile, boost: FleetBoost): number {
  const yieldSec = shipYieldPerSec(ship, boost);
  if (yieldSec <= 0) return Infinity;
  return ship.cargoSize / yieldSec;
}

// ── Fleet stats ───────────────────────────────────────────────────────────────

export function computeFleetStats(
  fleet: FleetProfile,
  shipProfiles: ShipProfile[]
): FleetStats {
  const profileMap = new Map(shipProfiles.map((s) => [s.id, s]));
  const boost = fleet.boost;

  let fleetYieldPerSec = 0;
  const groupStats: GroupStat[] = [];
  let minCargoFull = Infinity;

  for (const entry of fleet.entries) {
    const ship = profileMap.get(entry.shipProfileId);
    if (!ship || entry.count <= 0) continue;

    const ySec  = shipYieldPerSec(ship, boost);
    const cargo = cargoFullSec(ship, boost);

    groupStats.push({
      shipProfileId: ship.id,
      shipName:  ship.name,
      shipType:  ship.shipType,
      count:     entry.count,
      yieldPerSec:     ySec * entry.count,
      cargoFullTimeSec: cargo,
    });

    fleetYieldPerSec += ySec * entry.count;
    if (cargo < minCargoFull) minCargoFull = cargo;
  }

  return {
    fleetYieldPerSec,
    groupStats,
    cargoFullTimeSec: isFinite(minCargoFull) ? minCargoFull : 0,
    boosted: boost.active,
  };
}

// ── Mining results ────────────────────────────────────────────────────────────

export function computeMiningResults(
  asteroids: AsteroidRow[],
  fleet: FleetProfile,
  shipProfiles: ShipProfile[]
): MiningResult[] {
  const stats = computeFleetStats(fleet, shipProfiles);
  const totalVolume = asteroids.reduce((s, a) => s + a.volumeM3, 0);

  return asteroids.map((asteroid) => ({
    asteroid,
    timeSeconds: stats.fleetYieldPerSec > 0
      ? asteroid.volumeM3 / stats.fleetYieldPerSec
      : Infinity,
    percentOfField: totalVolume > 0
      ? (asteroid.volumeM3 / totalVolume) * 100
      : 0,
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
