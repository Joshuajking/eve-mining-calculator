import { SKILL_IDS } from './skillIds';

/**
 * Per-hull data used at calc time to compute effective yield multipliers
 * dynamically from a character's actual skill levels.
 *
 * turretRoleMult / droneRoleMult  — flat role bonus (always applied, skill-independent)
 * turretSkills / droneSkills      — per-skill entries; each contributes
 *                                   (1 + level × pctPerLevel / 100)
 * critChanceRoleMult              — hull multiplier on module base crit chance
 *                                   (e.g. 1.5 for Venture Consortium Issue)
 * cargoM3                         — ore hold size in m³
 *
 * Effective turret mult = turretRoleMult × ∏(1 + skillLevel × pctPerLevel / 100)
 */
export interface HullSkillEntry {
  id:           number;  // skill ID
  pctPerLevel:  number;  // bonus percent per skill level (e.g. 5 for +5%/level)
}

export interface HullBonus {
  cargoM3:            number;
  turretRoleMult:     number;
  turretSkills:       HullSkillEntry[];
  droneRoleMult:      number;
  droneSkills:        HullSkillEntry[];
  critChanceRoleMult: number;    // multiplies base crit chance for ore/gas turrets (1.0 = no bonus)
  iceCritChanceRoleMult?: number; // multiplies base crit chance for ice turrets only (falls back to critChanceRoleMult)
  // Ice harvester cycle time reduction: values < 1.0 reduce cycle time
  // e.g. Mackinaw role 0.75 = 25% faster; Exhumers 5%/level = each level × 0.95
  iceCycleRoleMult?:  number;          // role bonus (default 1.0 = no bonus)
  iceCycleSkills?:    HullSkillEntry[]; // per-skill entries (pctPerLevel = % reduction/level)
}

// Keyed by lowercase ship type name
export const HULL_BONUSES: Record<string, HullBonus> = {

  // ── Mining Frigates ─────────────────────────────────────────────────────────
  // All Mining Frigates: +5%/level Mining Frigate skill on strip miner yield
  // Role bonus doubles ore yield (2×)

  'venture': {
    cargoM3:            5000,
    turretRoleMult:     2.0,
    turretSkills:       [{ id: SKILL_IDS.MiningFrigate, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  // Venture Consortium Issue: same as Venture + 50% role bonus to crit chance
  'venture consortium issue': {
    cargoM3:            6250,
    turretRoleMult:     2.0,
    turretSkills:       [{ id: SKILL_IDS.MiningFrigate, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.5,
  },

  // Endurance: covert ops, ice + ore, 4× role bonus to ore turret yield
  'endurance': {
    cargoM3:            19000,
    turretRoleMult:     4.0,
    turretSkills:       [{ id: SKILL_IDS.MiningFrigate, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  // Prospect: covert ops, 2× role bonus + Expedition Frigates +5%/level
  'prospect': {
    cargoM3:            12500,
    turretRoleMult:     2.0,
    turretSkills:       [
      { id: SKILL_IDS.MiningFrigate,      pctPerLevel: 5 },
      { id: SKILL_IDS.ExpeditionFrigates, pctPerLevel: 5 },
    ],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  // ── Mining Destroyers ───────────────────────────────────────────────────────
  // All use the MiningDestroyer hull skill, plus a 50% role bonus on Pioneer variants.
  // Perseverance is ice-focused — MiningDestroyer gives ice harvesting bonuses only.

  // Pioneer: 50% role bonus to ore yield + MiningDestroyer +10%/lvl ore yield
  'pioneer': {
    cargoM3:            8000,
    turretRoleMult:     1.5,
    turretSkills:       [{ id: SKILL_IDS.MiningDestroyer, pctPerLevel: 10 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  // Pioneer Consortium Issue: same as Pioneer + 50% role bonus to crit chance
  'pioneer consortium issue': {
    cargoM3:            10000,
    turretRoleMult:     1.5,
    turretSkills:       [{ id: SKILL_IDS.MiningDestroyer, pctPerLevel: 10 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.5,
  },

  // Outrider (Mining Command Destroyer): no role bonus, MiningDestroyer +15%/lvl ore yield
  'outrider': {
    cargoM3:            20000,
    turretRoleMult:     1.0,
    turretSkills:       [{ id: SKILL_IDS.MiningDestroyer, pctPerLevel: 15 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  // Perseverance (ice-focused destroyer): MiningDestroyer skill gives ice bonuses only,
  // no ore yield bonus from role or skill.
  // Role bonus: "100% bonus to Ice Harvesting module critical hit chance"
  //   → iceCritChanceRoleMult 2.0 (ice lasers only — NOT strip miners)
  //   → critChanceRoleMult 1.0  (ore/gas turrets get no bonus)
  'perseverance': {
    cargoM3:              21000,
    turretRoleMult:       1.0,
    turretSkills:         [],
    droneRoleMult:        1.0,
    droneSkills:          [],
    critChanceRoleMult:   1.0,   // no bonus for ore strip miners
    iceCritChanceRoleMult: 2.0,  // +100% crit chance for Ice Mining Lasers
    iceCycleRoleMult:     1.0,
    iceCycleSkills:       [{ id: SKILL_IDS.MiningDestroyer, pctPerLevel: 5 }],
  },

  // ── Mining Barges ───────────────────────────────────────────────────────────
  // Mining Barge skill: +5%/level strip miner yield, no role mult

  'retriever': {
    cargoM3:            22000,
    turretRoleMult:     1.0,
    turretSkills:       [{ id: SKILL_IDS.MiningBarge, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  'covetor': {
    cargoM3:            7000,
    turretRoleMult:     1.0,
    turretSkills:       [{ id: SKILL_IDS.MiningBarge, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  'procurer': {
    cargoM3:            12000,
    turretRoleMult:     1.0,
    turretSkills:       [{ id: SKILL_IDS.MiningBarge, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
  },

  // ── Exhumers ────────────────────────────────────────────────────────────────
  // 25% role bonus + Exhumers +5%/level → at V: 1.25 × 1.25 = 1.5625

  'hulk': {
    cargoM3:            8500,
    turretRoleMult:     1.25,
    turretSkills:       [{ id: SKILL_IDS.Exhumers, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
    // Exhumers: -5%/level reduction in ice harvester activation time
    iceCycleRoleMult:   1.0,
    iceCycleSkills:     [{ id: SKILL_IDS.Exhumers, pctPerLevel: 5 }],
  },

  // Mackinaw: specialized ice exhumer — 25% role reduction to ice cycle time,
  // plus Exhumers -5%/level additional reduction
  'mackinaw': {
    cargoM3:            35000,
    turretRoleMult:     1.25,
    turretSkills:       [{ id: SKILL_IDS.Exhumers, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
    iceCycleRoleMult:   0.75,
    iceCycleSkills:     [{ id: SKILL_IDS.Exhumers, pctPerLevel: 5 }],
  },

  'skiff': {
    cargoM3:            15000,
    turretRoleMult:     1.25,
    turretSkills:       [{ id: SKILL_IDS.Exhumers, pctPerLevel: 5 }],
    droneRoleMult:      1.0,
    droneSkills:        [],
    critChanceRoleMult: 1.0,
    // Exhumers: -5%/level reduction in ice harvester activation time
    iceCycleRoleMult:   1.0,
    iceCycleSkills:     [{ id: SKILL_IDS.Exhumers, pctPerLevel: 5 }],
  },

  // ── Command / Support Ships ─────────────────────────────────────────────────
  // No turret bonus; drone bonus scales with hull skill only (confirmed from screenshots).
  // Porpoise: IndustrialCommandShips +10%/lvl  → at V: 1.5×
  // Orca:     IndustrialCommandShips +15%/lvl  → at V: 1.75×
  // Rorqual:  CapitalIndustrialShips +10%/lvl  → at V: 1.5×

  'porpoise': {
    cargoM3:            50000,
    turretRoleMult:     1.0,
    turretSkills:       [],
    droneRoleMult:      1.0,
    droneSkills:        [{ id: SKILL_IDS.IndustrialCommandShips, pctPerLevel: 10 }],
    critChanceRoleMult: 1.0,
  },

  'orca': {
    cargoM3:            150000,
    turretRoleMult:     1.0,
    turretSkills:       [],
    droneRoleMult:      1.0,
    droneSkills:        [{ id: SKILL_IDS.IndustrialCommandShips, pctPerLevel: 15 }],
    critChanceRoleMult: 1.0,
  },

  'rorqual': {
    cargoM3:            300000,
    turretRoleMult:     1.0,
    turretSkills:       [],
    droneRoleMult:      1.0,
    droneSkills:        [{ id: SKILL_IDS.CapitalIndustrialShips, pctPerLevel: 10 }],
    critChanceRoleMult: 1.0,
  },
};

export function getHullBonus(shipType: string): HullBonus | null {
  return HULL_BONUSES[shipType.toLowerCase().trim()] ?? null;
}

/**
 * Compute the effective yield multiplier for one axis (turret or drone).
 * result = roleMult × ∏(1 + charSkillLevel × pctPerLevel / 100)
 */
export function computeHullMult(
  roleMult:   number,
  skills:     HullSkillEntry[],
  charSkills: Record<number, number>,
): number {
  return skills.reduce(
    (acc, s) => acc * (1 + (charSkills[s.id] ?? 0) * s.pctPerLevel / 100),
    roleMult,
  );
}

/**
 * Compute the effective cycle time multiplier for ice harvesting.
 * Values < 1.0 mean faster cycle (reduction).
 * result = roleMult × ∏(1 - charSkillLevel × pctPerLevel / 100)
 */
export function computeHullCycleReduction(
  roleMult:   number,
  skills:     HullSkillEntry[],
  charSkills: Record<number, number>,
): number {
  return skills.reduce(
    (acc, s) => acc * (1 - (charSkills[s.id] ?? 0) * s.pctPerLevel / 100),
    roleMult,
  );
}
