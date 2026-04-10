/**
 * Mining-relevant implants by EVE type ID.
 *
 * Yield multipliers:
 *   Ore / ice implants  → multiplier applied to harvest yield
 *   Ice 'Yeti' series   → cycle time reduction stored as 1/(1−pct), e.g. −5% → ×1.0526
 *   Foreman Mindlinks   → boost Mining Foreman Burst (fleet-level effect, not per-miner yield);
 *                         stored as 1.0 so they don't alter individual yield calculations
 *                         but are tracked so the booster pilot's fit is visible in the UI.
 */
export const MINING_IMPLANTS: Record<number, number> = {
  // ── Slot 07 ──────────────────────────────────────────────────────────────
  // Michi's Excavation Augmentor (COSMOS) — +5% ore yield
  20700: 1.05,

  // ── Slot 10 • Ore Yield ───────────────────────────────────────────────
  // Inherent Implants 'Highwall' Mining MX series
  27102: 1.01,   // MX-1001  +1%
  22534: 1.03,   // MX-1003  +3%
  22535: 1.05,   // MX-1005  +5%

  // ── Slot 10 • Ice Harvesting ──────────────────────────────────────────
  // Inherent Implants 'Yeti' Ice Harvesting IH series (cycle time → effective yield)
  27103: 1 / 0.99,  // IH-1001  −1% cycle ≈ +1.01% effective yield
  22570: 1 / 0.97,  // IH-1003  −3% cycle ≈ +3.09% effective yield
  22571: 1 / 0.95,  // IH-1005  −5% cycle ≈ +5.26% effective yield

  // ── Slot 10 • Foreman Mindlinks ───────────────────────────────────────
  // These boost Mining Foreman Burst strength/duration (fleet-level, not per-miner).
  // Stored as 1.0 — tracked for the booster pilot's fit but excluded from yield math.
  22559: 1.0,   // Mining Foreman Mindlink   (+25% burst strength & duration)
  43775: 1.0,   // ORE Mining Director Mindlink (+25% Mining Foreman + Shield Command)
};

// ── Slot membership ──────────────────────────────────────────────────────────

/** All implants that occupy slot 7. */
export const SLOT7_IDS = [20700] as const;

/** All implants that occupy slot 10 (ore, ice, and foreman). */
export const SLOT10_IDS = [
  27102, 22534, 22535,   // Highwall MX  — ore yield
  27103, 22570, 22571,   // Yeti IH      — ice harvesting
  22559, 43775,          // Mindlinks    — foreman burst
] as const;

// ── Type sets ─────────────────────────────────────────────────────────────────

/** Implants that boost ore yield (Michi's + Highwall MX series). */
export const ORE_IMPLANT_IDS = [20700, 27102, 22534, 22535] as const;

/** Implants that reduce ice cycle time (Yeti IH series). */
export const ICE_IMPLANT_IDS = [27103, 22570, 22571] as const;

// ── Display names (pill buttons) ─────────────────────────────────────────────

/** Full name shown in the implant selector pills. */
export const MINING_IMPLANT_NAMES: Record<number, string> = {
  // Slot 7
  20700: "Michi's +5% ore",

  // Slot 10 — ore
  27102: 'Highwall MX-1001  +1% ore',
  22534: 'Highwall MX-1003  +3% ore',
  22535: 'Highwall MX-1005  +5% ore',

  // Slot 10 — ice
  27103: 'Yeti IH-1001  −1% ice cycle',
  22570: 'Yeti IH-1003  −3% ice cycle',
  22571: 'Yeti IH-1005  −5% ice cycle',

  // Slot 10 — foreman
  22559: 'Mining Foreman Mindlink',
  43775: 'ORE Mining Director Mindlink',
};

/** Short name shown on the character card badge. */
export const MINING_IMPLANT_BADGE: Record<number, string> = {
  20700: "Michi's +5%",
  27102: 'MX-1001 +1%',
  22534: 'MX-1003 +3%',
  22535: 'MX-1005 +5%',
  27103: 'Yeti IH-1001',
  22570: 'Yeti IH-1003',
  22571: 'Yeti IH-1005',
  22559: 'Foreman Link',
  43775: 'ORE Dir. Link',
};

/**
 * Returns the combined yield multiplier from the given implant type IDs.
 * Implants with a 1.0 multiplier (e.g. Mindlinks) are neutral and don't change the result.
 * Implants multiply together (not additive).
 */
export function getImplantYieldMult(implantTypeIds: number[]): number {
  return implantTypeIds.reduce((mult, id) => {
    return MINING_IMPLANTS[id] ? mult * MINING_IMPLANTS[id] : mult;
  }, 1.0);
}

/**
 * Returns the ore yield multiplier from ore-specific implants only
 * (Michi's Excavation + Highwall MX series). Yeti ice implants and Mindlinks are ignored.
 */
export function getOreImplantMult(ids: number[]): number {
  return ids.reduce((m, id) => {
    return (ORE_IMPLANT_IDS as readonly number[]).includes(id) && MINING_IMPLANTS[id]
      ? m * MINING_IMPLANTS[id]
      : m;
  }, 1.0);
}

/**
 * Returns the ice cycle-time reduction multiplier from ice-specific implants only
 * (Yeti IH series). Ore implants and Mindlinks are ignored.
 *
 * Yeti implants are stored in MINING_IMPLANTS as 1/(1−pct) effective-yield equivalents
 * (e.g. −5% cycle → 1/0.95). For iceCycleMult we need the cycle TIME factor (0.95),
 * so we invert: cycle factor = 1 / stored value.
 */
export function getIceCycleImplantMult(ids: number[]): number {
  return ids.reduce((m, id) => {
    return (ICE_IMPLANT_IDS as readonly number[]).includes(id) && MINING_IMPLANTS[id]
      ? m * (1 / MINING_IMPLANTS[id])   // invert: 1/(1/0.95) = 0.95
      : m;
  }, 1.0);
}

/**
 * Returns the mining category of an implant for UI filtering.
 * 'ore'     — Michi's + Highwall MX (boost ore yield)
 * 'ice'     — Yeti IH (reduce ice cycle time)
 * 'foreman' — Mindlinks (fleet-level burst effect, neutral to individual yield)
 * null      — unknown / not a mining implant
 */
export function getImplantMiningType(id: number): 'ore' | 'ice' | 'foreman' | null {
  if ((ORE_IMPLANT_IDS as readonly number[]).includes(id)) return 'ore';
  if ((ICE_IMPLANT_IDS as readonly number[]).includes(id)) return 'ice';
  if (id === 22559 || id === 43775) return 'foreman';
  return null;
}
