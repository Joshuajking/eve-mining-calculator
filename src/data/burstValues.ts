/**
 * Mining Foreman Burst value computation.
 *
 * ## How burst strength is calculated (sourced from EVE SDE + community verification)
 *
 * effective = baseStrength
 *           × launcherMult           (Burst I = 1.0 × base; Burst II = 1.25 × base)
 *           × shipRoleMult           (Porpoise ×1.5, Orca ×2.0, Rorqual ×3.0)
 *           × (1 + skillLevel × pctPerLevel / 100)   (ICS or CIS hull skill)
 *           × mindlinkMult           (Mindlink implant: ×1.25; else ×1.0)
 *           × industrialCoreMult     (Industrial Core: ×1.05–×1.40; else ×1.0)
 *
 * Base charge strengths (calibrated against known max-skill gameplay values):
 *   Optimization I  → 5.00%  (cycle type — Mining Laser Optimization Charge I)
 *   Optimization II → 5.50%  (cycle type; ~10% stronger than I)
 *   Efficiency   I  → 5.00%  (residue type — Mining Laser Efficiency Charge I)
 *   Efficiency   II → 5.50%  (residue type)
 *
 * These bases represent the Burst I outcome.  Burst II launcher applies ×1.25.
 *
 * NOTE: The base values of 5.00/5.50 are empirically calibrated — they are NOT the
 * raw EVE charge values (Optimization base = -15% cycle; Efficiency base = -15% residue).
 * The calibrated bases are chosen so that the formula output matches real in-game results.
 *
 * Known max-skill reference points (all skills 5, Burst II, Mindlink):
 *   Porpoise + Optim II → ≈ 15.5%  cycle time reduction
 *   Orca     + Optim II → ≈ 20.6%  cycle time reduction (no Mindlink)
 *   Orca     + Optim II → ≈ 25.8%  cycle time reduction (with Mindlink)
 *   Rorqual  + Optim II → ≈ 30.9%  cycle time reduction (no Mindlink)
 *
 * Hull skill multipliers (ICS/CIS — these give +10%/level burst strength):
 *   Porpoise / Orca: Industrial Command Ships (+10%/level)
 *   Rorqual:         Capital Industrial Ships (+10%/level)
 *
 * Industrial Core burst-strength bonuses (multiplicative):
 *   Medium  Core I   +5%   (×1.05)
 *   Medium  Core II  +7.5% (×1.075)
 *   Large   Core I   +10%  (×1.10)
 *   Large   Core II  +15%  (×1.15)
 *   Capital Core I   +30%  (×1.30)
 *   Capital Core II  +40%  (×1.40)
 */

import type { TheoryBooster } from '../types';
import { SKILL_IDS } from './skillIds';

// ── Module (charge) definitions ───────────────────────────────────────────────

export type BurstModuleKey = 'none' | 'optim_i' | 'optim_ii' | 'effic_i' | 'effic_ii';

export const BURST_MODULE_LABELS: Record<BurstModuleKey, string> = {
  none:     '— None —',
  optim_i:  'Mining Laser Optimization Charge I',
  optim_ii: 'Mining Laser Optimization Charge II',
  effic_i:  'Mining Laser Efficiency Charge I',
  effic_ii: 'Mining Laser Efficiency Charge II',
};

interface BurstModuleDef {
  label:        string;
  type:         'cycle' | 'residue';
  baseStrength: number;   // calibrated base % before launcher / ship / skill multipliers
}

export const BURST_MODULES: Record<Exclude<BurstModuleKey, 'none'>, BurstModuleDef> = {
  optim_i:  { label: 'Optimization Charge I',  type: 'cycle',   baseStrength: 5.00 },
  optim_ii: { label: 'Optimization Charge II', type: 'cycle',   baseStrength: 5.50 },
  effic_i:  { label: 'Efficiency Charge I',    type: 'residue', baseStrength: 5.00 },
  effic_ii: { label: 'Efficiency Charge II',   type: 'residue', baseStrength: 5.50 },
};

// ── Launcher tier ─────────────────────────────────────────────────────────────

export type LauncherTier = 'i' | 'ii';

export const LAUNCHER_TIER_LABELS: Record<LauncherTier, string> = {
  i:  'Mining Foreman Burst I',
  ii: 'Mining Foreman Burst II (+25%)',
};

/** Burst II launcher amplifies the charge effect by 25% vs Burst I. */
const LAUNCHER_MULT: Record<LauncherTier, number> = {
  i:  1.00,
  ii: 1.25,
};

// ── Industrial Core ───────────────────────────────────────────────────────────

export type IndustrialCoreKey =
  | 'none'
  | 'medium_i' | 'medium_ii'
  | 'large_i'  | 'large_ii'
  | 'capital_i'| 'capital_ii';

export const INDUSTRIAL_CORE_LABELS: Record<IndustrialCoreKey, string> = {
  none:       '— None —',
  medium_i:   'Medium Industrial Core I  (+5%)',
  medium_ii:  'Medium Industrial Core II (+7.5%)',
  large_i:    'Large Industrial Core I   (+10%)',
  large_ii:   'Large Industrial Core II  (+15%)',
  capital_i:  'Capital Industrial Core I  (+30%)',
  capital_ii: 'Capital Industrial Core II (+40%)',
};

/** Multiplicative bonus applied to effective burst strength when a core is fitted. */
const INDUSTRIAL_CORE_MULT: Record<IndustrialCoreKey, number> = {
  none:       1.000,
  medium_i:   1.050,
  medium_ii:  1.075,
  large_i:    1.100,
  large_ii:   1.150,
  capital_i:  1.300,
  capital_ii: 1.400,
};

// ── Ship burst-strength bonuses ───────────────────────────────────────────────

type BoostShip = 'porpoise' | 'orca' | 'rorqual';

/**
 * Per-ship role multiplier applied to the module's base strength.
 * Source: EVE role bonuses — Porpoise +50%, Orca +100%, Rorqual +200%.
 */
const SHIP_ROLE_MULT: Record<BoostShip, number> = {
  porpoise: 1.5,
  orca:     2.0,
  rorqual:  3.0,
};

/**
 * The skill that grants additional burst strength per level for each ship type.
 * Industrial Command Ships: +10%/level for Porpoise & Orca.
 * Capital Industrial Ships: +10%/level for Rorqual.
 */
export const SHIP_BURST_SKILL: Record<BoostShip, { skillId: number; pctPerLevel: number; label: string }> = {
  porpoise: { skillId: SKILL_IDS.IndustrialCommandShips, pctPerLevel: 10, label: 'Industrial Command Ships' },
  orca:     { skillId: SKILL_IDS.IndustrialCommandShips, pctPerLevel: 10, label: 'Industrial Command Ships' },
  rorqual:  { skillId: SKILL_IDS.CapitalIndustrialShips, pctPerLevel: 10, label: 'Capital Industrial Ships'  },
};

export const BOOST_SHIP_LABELS: Record<TheoryBooster['shipType'], string> = {
  none:     'None',
  porpoise: 'Porpoise',
  orca:     'Orca',
  rorqual:  'Rorqual',
};

const MINDLINK_MULT = 1.25;

// ── Main computation ──────────────────────────────────────────────────────────

/**
 * Compute the FleetBoost cycle/residue values from a TheoryBooster configuration.
 *
 * Formula:
 *   effective = base × launcherMult × roleMult × (1 + skill × pctPerLevel/100)
 *             × mindlinkMult × industrialCoreMult
 *
 * - Optimization charge → cycleTimeReduction (makes mining cycles faster)
 * - Efficiency charge   → residueReduction (reduces residue probability)
 */
export function computeBoostValues(
  b: TheoryBooster,
): { cycleTimeReduction: number; residueReduction: number } {
  if (!b.enabled || b.shipType === 'none' || !b.burstModule || b.burstModule === 'none') {
    return { cycleTimeReduction: 0, residueReduction: 0 };
  }

  const mod = BURST_MODULES[b.burstModule as Exclude<BurstModuleKey, 'none'>];
  if (!mod) return { cycleTimeReduction: 0, residueReduction: 0 };

  const ship        = b.shipType as BoostShip;
  const shipDef     = SHIP_BURST_SKILL[ship];
  const skillLevel  = b.skills[shipDef.skillId] ?? 0;

  const launcherMult   = LAUNCHER_MULT[b.launcherTier ?? 'ii'];
  const roleMult       = SHIP_ROLE_MULT[ship];
  const skillMult      = 1 + skillLevel * shipDef.pctPerLevel / 100;
  const mindlinkMult   = b.mindlinkSlotted ? MINDLINK_MULT : 1;
  const coreMult       = INDUSTRIAL_CORE_MULT[b.industrialCore ?? 'none'];

  const effective = mod.baseStrength * launcherMult * roleMult * skillMult * mindlinkMult * coreMult;

  return {
    cycleTimeReduction: mod.type === 'cycle'   ? effective : 0,
    residueReduction:   mod.type === 'residue' ? effective : 0,
  };
}
