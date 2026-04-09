/**
 * Mining yield bonus multipliers per ship hull (applied on top of skills).
 * These are role bonuses + ship skill bonuses at the relevant skill level.
 * We store the TOTAL multiplier at max relevant skill (Exhumers V / Mining Barge V).
 *
 * turretYieldMult: multiplies effective turret yield
 * droneYieldMult: multiplies effective drone yield
 */
export interface HullBonus {
  turretYieldMult: number;
  droneYieldMult: number;
}

// Keyed by lowercase ship type name
export const HULL_BONUSES: Record<string, HullBonus> = {
  // ── Exhumers (Exhumers V = +25% role + 5×5% skill = +50% total on top of base) ──
  // Hulk: 2× strip miners, +25% yield role bonus, +5%/level Exhumers = 1.25 * 1.25 = 1.5625 at V
  'hulk':      { turretYieldMult: 1.5625, droneYieldMult: 1.0  },
  // Mackinaw: ore hold focus, moderate yield — +25% role, +5%/level Exhumers = 1.5625
  'mackinaw':  { turretYieldMult: 1.5625, droneYieldMult: 1.0  },
  // Skiff: tank focus, +25% role, +5%/level Exhumers = 1.5625
  'skiff':     { turretYieldMult: 1.5625, droneYieldMult: 1.0  },

  // ── Mining Barges (Mining Barge V = +5%×5 = +25% on top of role) ──
  // Retriever: 2 strip miners, +25% role = 1.25 * 1.25 = 1.5625... actually Mining Barge gives
  // +5%/level to strip miner yield = at V 1.25× role × 1.25× skill = 1.5625 — same
  // Let's use correct values: role bonus only (no skill bonus stacking differently)
  // Retriever: 2 strips, role: none extra (just 2 strips). Mining Barge V = 25% bonus
  'retriever': { turretYieldMult: 1.25, droneYieldMult: 1.0 },
  'covetor':   { turretYieldMult: 1.25, droneYieldMult: 1.0 },
  'procurer':  { turretYieldMult: 1.25, droneYieldMult: 1.0 },

  // ── Venture ──────────────────────────────────────────────────────────────────
  // 2 turrets, +5%/level Mining Frigate skill (max V = +25%)
  'venture':   { turretYieldMult: 1.25, droneYieldMult: 1.0 },

  // ── Endurance (ice/ore) ───────────────────────────────────────────────────────
  'endurance': { turretYieldMult: 1.25, droneYieldMult: 1.0 },

  // ── Porpoise / Orca / Rorqual (command/drone focused) ────────────────────────
  'porpoise':  { turretYieldMult: 1.0,  droneYieldMult: 1.5  },
  'orca':      { turretYieldMult: 1.0,  droneYieldMult: 2.0  },
  'rorqual':   { turretYieldMult: 1.0,  droneYieldMult: 2.5  },
};

export function getHullBonus(shipType: string): HullBonus | null {
  return HULL_BONUSES[shipType.toLowerCase().trim()] ?? null;
}
