import type { FleetProfile, FleetStats, MiningResult, AsteroidRow } from '../types';

export function computeFleetStats(profile: FleetProfile): FleetStats {
  const critFrac = profile.critChance / 100;
  const residueFrac = profile.residueChance / 100;
  const critBonusFrac = profile.critBonusYield / 100;

  // Average raw yield per turret per cycle (accounting for crit)
  const avgRawPerTurret = profile.yieldPerTurret * (1 + critFrac * critBonusFrac);

  // Net yield after residue waste
  const netYieldPerTurret = avgRawPerTurret * (1 - residueFrac);

  const netYieldPerShipCycle = netYieldPerTurret * profile.turretsPerShip;
  const fleetYieldPerCycle = netYieldPerShipCycle * profile.numShips;
  const fleetYieldPerSec = fleetYieldPerCycle / profile.cycleDuration;

  const cargoFullCycles = profile.cargoSize / netYieldPerShipCycle;
  const cargoFullTimeSec = cargoFullCycles * profile.cycleDuration;

  return {
    netYieldPerTurret,
    netYieldPerShipCycle,
    fleetYieldPerCycle,
    fleetYieldPerSec,
    cargoFullCycles,
    cargoFullTimeSec,
  };
}

export function computeMiningResults(
  asteroids: AsteroidRow[],
  profile: FleetProfile
): MiningResult[] {
  const stats = computeFleetStats(profile);
  const totalVolume = asteroids.reduce((sum, a) => sum + a.volumeM3, 0);

  return asteroids.map((asteroid) => ({
    asteroid,
    timeSeconds: asteroid.volumeM3 / stats.fleetYieldPerSec,
    percentOfField: totalVolume > 0 ? (asteroid.volumeM3 / totalVolume) * 100 : 0,
  }));
}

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
