import type { ParsedFit } from './fitParser';
import type { ShipProfile } from '../types';
import { SKILL_IDS } from '../data/skillIds';
import { getHullBonus } from '../data/shipHullBonuses';
import { resolveResidueChance } from '../data/miningModules';

const DEFAULT_CARGO = 10000; // fallback if ship type not in hull data

export interface FitYieldPreview {
  // Identity
  shipType: string;

  // Cargo (from ship hull data)
  cargoSize: number;

  // Turrets
  turretsEnabled:    boolean;
  turretsPerShip:    number;
  yieldPerTurret:    number;   // skill-adjusted (or base if no skills)
  baseTurretYield:   number;   // raw module yield before skills
  turretCycle:       number;
  turretModuleName?: string;
  residueChance:     number;   // % — from module + crystal tier
  critChance:        number;   // % — from module
  critBonusYield:    number;   // % — from module

  // Drones
  dronesEnabled:                 boolean;
  droneCount:                    number;
  yieldPerDrone:                 number;
  baseDroneYield:                number;
  droneCycle:                    number;
  droneModuleName?:              string;
  droneResidueChance:            number;
  droneResidueVolumeMultiplier:  number;

  // For display in the preview modal
  turretSkillMult:  number;
  droneSkillMult:   number;
  miningLevel:      number;
  astroLevel:       number;
  droneInterfLevel: number;
  droneMiningLevel: number;
}

/**
 * Given a parsed EFT fit and a skill map (skillId → level),
 * calculate effective yields and extract all ship/module attributes.
 */
export function yieldFromFit(
  fit: ParsedFit,
  skills: Record<number, number>
): FitYieldPreview {
  const skill = (id: number) => skills[id] ?? 0;

  const miningLevel      = skill(SKILL_IDS.Mining);
  const astroLevel       = skill(SKILL_IDS.Astrogeology);
  const droneInterfLevel = skill(SKILL_IDS.DroneInterfacing);
  const droneMiningLevel = skill(SKILL_IDS.MiningDroneOperation);

  const turretSkillMult = (1 + miningLevel * 0.05) * (1 + astroLevel * 0.05);
  const droneSkillMult  = (1 + droneInterfLevel * 0.10) * (1 + droneMiningLevel * 0.05);

  // ── Cargo from hull data ──────────────────────────────────────────────────
  const hull     = getHullBonus(fit.shipType);
  const cargoSize = hull?.cargoM3 ?? DEFAULT_CARGO;

  // ── Turrets ───────────────────────────────────────────────────────────────
  const primaryTurret  = fit.turrets.sort((a, b) => b.quantity - a.quantity)[0];
  const turretsEnabled = Boolean(primaryTurret?.stats);
  const turretsPerShip = primaryTurret?.quantity ?? 0;
  const baseYieldT     = primaryTurret?.stats?.baseYield ?? 0;
  const turretCycle    = primaryTurret?.stats?.cycleTime ?? 60;
  const yieldPerTurret = Math.round(baseYieldT * turretSkillMult * 100) / 100;

  // Residue: module type + loaded crystal tier
  const residueChance = primaryTurret?.stats
    ? resolveResidueChance(primaryTurret.stats, primaryTurret.charge ?? '')
    : 0;

  // Crit: from module stats
  const critChance     = primaryTurret?.stats?.critChance     ?? 0;
  const critBonusYield = primaryTurret?.stats?.critBonusYield ?? 0;

  // ── Drones ────────────────────────────────────────────────────────────────
  const primaryDrone  = fit.drones.sort((a, b) => b.quantity - a.quantity)[0];
  const dronesEnabled = Boolean(primaryDrone?.stats);
  const droneCount    = primaryDrone?.quantity ?? 0;
  const baseYieldD    = primaryDrone?.stats?.baseYield ?? 0;
  const droneCycle    = primaryDrone?.stats?.cycleTime ?? 60;
  const yieldPerDrone = Math.round(baseYieldD * droneSkillMult * 100) / 100;

  // Drone residue: mining drones in EVE don't currently have residue
  const droneResidueChance           = primaryDrone?.stats?.baseResidueChance ?? 0;
  const droneResidueVolumeMultiplier = 0;

  return {
    shipType: fit.shipType,
    cargoSize,
    turretsEnabled,
    turretsPerShip,
    yieldPerTurret,
    baseTurretYield:  baseYieldT,
    turretCycle,
    turretModuleName: primaryTurret?.name,
    residueChance,
    critChance,
    critBonusYield,
    dronesEnabled,
    droneCount,
    yieldPerDrone,
    baseDroneYield:               baseYieldD,
    droneCycle,
    droneModuleName:              primaryDrone?.name,
    droneResidueChance,
    droneResidueVolumeMultiplier,
    turretSkillMult,
    droneSkillMult,
    miningLevel,
    astroLevel,
    droneInterfLevel,
    droneMiningLevel,
  };
}

/** Merge a FitYieldPreview into an existing partial ShipProfile form state */
export function applyFitToProfile(
  preview: FitYieldPreview,
  existing: Omit<ShipProfile, 'id'>
): Omit<ShipProfile, 'id'> {
  return {
    ...existing,
    shipType:                      preview.shipType || existing.shipType,
    cargoSize:                     preview.cargoSize,
    residueChance:                 preview.residueChance,
    critChance:                    preview.critChance,
    critBonusYield:                preview.critBonusYield,
    turretsEnabled:                preview.turretsEnabled,
    turretsPerShip:                preview.turretsPerShip,
    yieldPerTurret:                preview.yieldPerTurret,
    baseTurretYield:               preview.baseTurretYield,
    turretCycle:                   preview.turretCycle,
    turretModuleName:              preview.turretModuleName,
    dronesEnabled:                 preview.dronesEnabled,
    droneCount:                    preview.droneCount,
    yieldPerDrone:                 preview.yieldPerDrone,
    baseDroneYield:                preview.baseDroneYield,
    droneCycle:                    preview.droneCycle,
    droneModuleName:               preview.droneModuleName,
    droneResidueChance:            preview.droneResidueChance,
    droneResidueVolumeMultiplier:  preview.droneResidueVolumeMultiplier,
  };
}
