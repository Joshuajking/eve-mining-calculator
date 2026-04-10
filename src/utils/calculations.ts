import type { ShipProfile, FleetProfile, FleetStats, FleetBoost, GroupStat, MiningResult, AsteroidRow } from '../types';
import type { StoredSkills } from '../services/esi/types';
import { SKILL_IDS } from '../data/skillIds';
import { getHullBonus, computeHullMult, computeHullCycleReduction } from '../data/shipHullBonuses';
import { getOreImplantMult, getIceCycleImplantMult } from '../data/miningImplants';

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

interface SkillMults {
  turret:             number; // skill + hull combined turret mult (ore strip miners)
  drone:              number; // skill + hull combined drone mult
  critChanceHullMult: number; // hull role bonus on module base crit chance (VCI = 1.5)
  critChanceAdd:      number; // flat %pts added after hull mult (Mining Precision)
  critBonusMult:      number; // multiplier on ship.critBonusYield (Mining Exploitation)
  // Ice / gas cycle time: values < 1.0 reduce cycle time (1.0 = no reduction)
  iceCycleMult:       number; // IceHarvesting skill + hull ice bonus combined
  gasCycleMult:       number; // GasCloudHarvesting skill (no hull bonus currently)
  // Gas yield: hull role bonus only (Mining/Astrogeology don't boost gas)
  gasYieldMult:       number; // hull turret mult × implants × booster (no ore skills)
}

/** Detect what kind of turret a ship has based on its module name. */
export function turretType(moduleName?: string): 'ore' | 'ice' | 'gas' {
  if (!moduleName) return 'ore';
  const n = moduleName.toLowerCase();
  if (n.includes('ice') || n.includes('harvester')) return 'ice';
  if (n.includes('gas') || n.includes('scoop'))     return 'gas';
  return 'ore';
}

/** Character skill-only multipliers (no hull). Hull is added per-ship in computeFleetStats. */
function baseSkillMults(skills: Record<number, number>) {
  const s = (id: number) => (id > 0 ? skills[id] ?? 0 : 0);
  return {
    turret:        (1 + s(SKILL_IDS.Mining) * 0.05) * (1 + s(SKILL_IDS.Astrogeology) * 0.05),
    drone:         (1 + s(SKILL_IDS.DroneInterfacing) * 0.10)
                 * (1 + s(SKILL_IDS.MiningDroneOperation) * 0.05)
                 * (1 + s(SKILL_IDS.MiningDroneSpecialization) * 0.02),
    critChanceAdd: s(SKILL_IDS.MiningPrecision) * 10,
    critBonusMult: 1 + s(SKILL_IDS.MiningExploitation) * 0.05,
  };
}

function shipRates(ship: ShipProfile, boost: FleetBoost, skillMults?: SkillMults): ShipRates {
  // Hull crit mult scales the module base chance; Mining Precision adds flat points on top
  const effectiveCritChance = ship.critChance * (skillMults?.critChanceHullMult ?? 1)
                            + (skillMults?.critChanceAdd ?? 0);
  const effectiveCritBonus  = ship.critBonusYield * (skillMults?.critBonusMult ?? 1);
  const critFrac  = effectiveCritChance / 100;
  const critBonus = effectiveCritBonus / 100;
  const critMult  = 1 + critFrac * critBonus;
  const boostActive = boost.active;

  const yieldMult = boostActive ? (1 + boost.yieldBonus / 100) : 1;

  let yieldPerSec     = 0;
  let depletionPerSec = 0;

  // ── Turrets / strip miners / ice harvesters / gas scoops ───────────────────
  if (ship.turretsEnabled && ship.turretsPerShip > 0 && ship.turretCycle > 0) {
    const effectiveTurrets = ship.turretsPerShip + (boostActive ? boost.extraTurrets : 0);

    // Cycle time: ore = flat, ice/gas = skill-based reduction applied on top of boost
    const tType = turretType(ship.turretModuleName);
    const moduleCycleMult = !skillMults ? 1.0
      : tType === 'ice' ? skillMults.iceCycleMult
      : tType === 'gas' ? skillMults.gasCycleMult
      : 1.0;
    const effectiveCycle = ship.turretCycle * moduleCycleMult
                         * (boostActive ? (1 - boost.cycleTimeReduction / 100) : 1);

    const effectiveResidue = boostActive
      ? ship.residueChance * (1 - boost.residueReduction / 100)
      : ship.residueChance;

    // Yield multiplier: ore uses full skill+hull mult; gas uses hull-only mult; ice = no yield mult
    const effectiveTurretYield = (() => {
      if (!skillMults || ship.baseTurretYield == null) return ship.yieldPerTurret;
      if (tType === 'gas') return ship.baseTurretYield * skillMults.gasYieldMult;
      if (tType === 'ice') return ship.baseTurretYield; // no skill yield bonus for ice
      return ship.baseTurretYield * skillMults.turret;
    })();

    // Turret model: residue reduces effective yield (simplified flat reduction)
    const avgRaw       = effectiveTurretYield * yieldMult * critMult;
    const netPerTurret = avgRaw * (1 - effectiveResidue / 100);
    const tYield       = (netPerTurret * effectiveTurrets) / effectiveCycle;

    yieldPerSec     += tYield;
    depletionPerSec += tYield; // turrets: depletion ≈ yield in this model
  }

  // ── Mining drones ───────────────────────────────────────────────────────────
  if (ship.dronesEnabled && ship.droneCount > 0 && ship.droneCycle > 0) {
    const effectiveDrones = ship.droneCount + (boostActive ? boost.extraTurrets : 0);
    const effectiveCycle  = ship.droneCycle * (boostActive ? (1 - boost.cycleTimeReduction / 100) : 1);

    // If base yield is stored and character skills provided, recalculate from base
    const effectiveDroneYield = (skillMults && ship.baseDroneYield != null)
      ? ship.baseDroneYield * skillMults.drone
      : ship.yieldPerDrone;

    // Drones: you always get full yield; residue destroys EXTRA volume from asteroid
    const rawPerDrone   = effectiveDroneYield * yieldMult * critMult;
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
  shipProfiles: ShipProfile[],
  skillsMap?: Record<number, StoredSkills>,
  charImplants?: Record<number, number[]>,
  charBoostersMap?: Record<number, number>,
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

    // Apply character skills, hull bonuses, and implants if this entry is linked to a character
    let charMults: SkillMults | undefined;
    if (entry.charId && skillsMap?.[entry.charId]) {
      const charSkills = skillsMap[entry.charId].skills;
      const base       = baseSkillMults(charSkills);

      // Hull bonus — computed dynamically from character's actual skill levels
      const hullBonus  = ship.shipType ? getHullBonus(ship.shipType) : null;
      const hullTurret = hullBonus
        ? computeHullMult(hullBonus.turretRoleMult, hullBonus.turretSkills, charSkills)
        : 1.0;
      const hullDrone  = hullBonus
        ? computeHullMult(hullBonus.droneRoleMult, hullBonus.droneSkills, charSkills)
        : 1.0;
      // Ice turrets use iceCritChanceRoleMult if defined (e.g. Perseverance ice-only bonus)
      const tTypeForCrit = turretType(ship.turretModuleName);
      const critChanceHullMult = tTypeForCrit === 'ice' && hullBonus?.iceCritChanceRoleMult != null
        ? hullBonus.iceCritChanceRoleMult
        : (hullBonus?.critChanceRoleMult ?? 1.0);

      // Implant bonus — split by mining type so ore/ice implants don't cross-contaminate
      const implantIds        = charImplants?.[entry.charId] ?? [];
      const oreImplantMult    = getOreImplantMult(implantIds);       // Michi + Highwall MX only
      const iceCycleImplMult  = getIceCycleImplantMult(implantIds);  // Yeti IH only (as cycle mult)

      // Drug booster bonus (manual % input by user)
      const boosterMult = 1 + (charBoostersMap?.[entry.charId] ?? 0) / 100;

      // Ice cycle time reduction: IceHarvesting -5%/level + hull ice reduction + Yeti implant
      const iceHullCycle = computeHullCycleReduction(
        hullBonus?.iceCycleRoleMult ?? 1.0,
        hullBonus?.iceCycleSkills   ?? [],
        charSkills,
      );
      const iceCycleMult  = (1 - (charSkills[SKILL_IDS.IceHarvesting] ?? 0) * 0.05)
                          * iceHullCycle
                          * iceCycleImplMult;  // Yeti IH applied here, not to ore yield

      // Gas cycle time reduction: GasCloudHarvesting -5%/level
      const gasCycleMult  = 1 - (charSkills[SKILL_IDS.GasCloudHarvesting] ?? 0) * 0.05;

      // Gas yield: hull role bonus + booster only (no mining implants affect gas)
      const gasYieldMult  = hullTurret * boosterMult;

      charMults = {
        turret:             base.turret * hullTurret * oreImplantMult * boosterMult,
        drone:              base.drone  * hullDrone  * oreImplantMult * boosterMult,
        critChanceHullMult,
        critChanceAdd:      base.critChanceAdd,
        critBonusMult:      base.critBonusMult,
        iceCycleMult,
        gasCycleMult,
        gasYieldMult,
      };
    }

    const rates = shipRates(ship, boost, charMults);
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
  shipProfiles: ShipProfile[],
  skillsMap?: Record<number, StoredSkills>,
  charImplants?: Record<number, number[]>,
  charBoostersMap?: Record<number, number>,
): MiningResult[] {
  const stats = computeFleetStats(fleet, shipProfiles, skillsMap, charImplants, charBoostersMap);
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
