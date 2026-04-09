import type { ParsedFit } from './fitParser';
import type { ShipProfile } from '../types';
import { SKILL_IDS } from '../data/skillIds';

export interface FitYieldPreview {
  // Calculated field values (ready to spread into ShipProfile form)
  shipType:          string;
  turretsEnabled:    boolean;
  turretsPerShip:    number;
  yieldPerTurret:    number;   // skill-adjusted (or base if no skills)
  baseTurretYield:   number;   // raw module yield before skills
  turretCycle:       number;
  turretModuleName?: string;   // e.g. "Modulated Strip Miner II"
  dronesEnabled:     boolean;
  droneCount:        number;
  yieldPerDrone:     number;   // skill-adjusted (or base if no skills)
  baseDroneYield:    number;   // raw drone yield before skills
  droneCycle:        number;
  droneModuleName?:  string;   // e.g. "Augmented Mining Drone"

  // For display in the preview modal
  turretSkillMult:  number;  // e.g. 1.5625
  droneSkillMult:   number;
  miningLevel:      number;
  astroLevel:       number;
  droneInterfLevel: number;
  droneMiningLevel: number;
}

/**
 * Given a parsed EFT fit and a skill map (skillId → level),
 * calculate the effective yield/drone/cycle values.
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

  // Turret skill multiplier: Mining × Astrogeology
  const turretSkillMult = (1 + miningLevel * 0.05) * (1 + astroLevel * 0.05);
  // Drone skill multiplier: Drone Interfacing × Mining Drone Operation
  const droneSkillMult  = (1 + droneInterfLevel * 0.10) * (1 + droneMiningLevel * 0.05);

  // ── Turrets ──────────────────────────────────────────────────────────────
  // Use the most common turret type found (first one, or most numerous)
  const primaryTurret  = fit.turrets.sort((a, b) => b.quantity - a.quantity)[0];
  const turretsEnabled = Boolean(primaryTurret?.stats);
  const turretsPerShip = primaryTurret?.quantity ?? 0;
  const baseYieldT     = primaryTurret?.stats?.baseYield ?? 0;
  const turretCycle    = primaryTurret?.stats?.cycleTime ?? 60;
  const yieldPerTurret = Math.round(baseYieldT * turretSkillMult * 100) / 100;

  // ── Drones ───────────────────────────────────────────────────────────────
  const primaryDrone  = fit.drones.sort((a, b) => b.quantity - a.quantity)[0];
  const dronesEnabled = Boolean(primaryDrone?.stats);
  const droneCount    = primaryDrone?.quantity ?? 0;
  const baseYieldD    = primaryDrone?.stats?.baseYield ?? 0;
  const droneCycle    = primaryDrone?.stats?.cycleTime ?? 60;
  const yieldPerDrone = Math.round(baseYieldD * droneSkillMult * 100) / 100;

  return {
    shipType:          fit.shipType,
    turretsEnabled,
    turretsPerShip,
    yieldPerTurret,
    baseTurretYield:   baseYieldT,
    turretCycle,
    turretModuleName:  primaryTurret?.name,
    dronesEnabled,
    droneCount,
    yieldPerDrone,
    baseDroneYield:    baseYieldD,
    droneCycle,
    droneModuleName:   primaryDrone?.name,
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
    shipType:          preview.shipType || existing.shipType,
    turretsEnabled:    preview.turretsEnabled,
    turretsPerShip:    preview.turretsPerShip,
    yieldPerTurret:    preview.yieldPerTurret,
    baseTurretYield:   preview.baseTurretYield,
    turretCycle:       preview.turretCycle,
    turretModuleName:  preview.turretModuleName,
    dronesEnabled:     preview.dronesEnabled,
    droneCount:        preview.droneCount,
    yieldPerDrone:     preview.yieldPerDrone,
    baseDroneYield:    preview.baseDroneYield,
    droneCycle:        preview.droneCycle,
    droneModuleName:   preview.droneModuleName,
  };
}
