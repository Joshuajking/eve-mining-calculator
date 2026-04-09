/**
 * Mining yield implants by EVE type ID.
 *
 * Ore yield implants:
 *   yieldMult = multiplier applied directly to turret + drone yield
 *
 * Ice harvesting implants (Yeti):
 *   Reduce cycle time → stored as equivalent yield multiplier = 1/(1 - pct)
 *   e.g. -5% cycle ≈ ×1.0526 yield per hour
 */
export const MINING_IMPLANTS: Record<number, number> = {
  // Slot 7 — Michi's Excavation Augmentor
  20700: 1.05,    // Michi's Excavation Augmentor (+5% ore yield)

  // Slot 10 — Inherent Implants 'Highwall' Mining (ore yield)
  27102: 1.01,    // Highwall MX-1001 (+1% ore yield)
  22534: 1.03,    // Highwall MX-1003 (+3% ore yield)
  22535: 1.05,    // Highwall MX-1005 (+5% ore yield)

  // Slot 10 — Inherent Implants 'Yeti' Ice Harvesting (cycle time → effective yield)
  27103: 1 / 0.99,   // Yeti IH-1001 (−1% cycle ≈ +1.01% effective yield)
  22570: 1 / 0.97,   // Yeti IH-1003 (−3% cycle ≈ +3.09% effective yield)
  22571: 1 / 0.95,   // Yeti IH-1005 (−5% cycle ≈ +5.26% effective yield)
};

// ── Slot membership ──────────────────────────────────────────────────────────
/** Implants that occupy implant slot 7 */
export const SLOT7_IDS  = [20700] as const;

/** Implants that occupy implant slot 10 — ore yield sub-group */
export const SLOT10_ORE_IDS  = [27102, 22534, 22535] as const;

/** Implants that occupy implant slot 10 — ice harvesting sub-group */
export const SLOT10_ICE_IDS  = [27103, 22570, 22571] as const;

// ── Display names ────────────────────────────────────────────────────────────
/** Full descriptive name for each implant (used in pill buttons). */
export const MINING_IMPLANT_NAMES: Record<number, string> = {
  // Slot 7
  20700: "Michi's • Ore +5%",

  // Slot 10 — ore
  27102: 'Highwall MX-1001 • Ore +1%',
  22534: 'Highwall MX-1003 • Ore +3%',
  22535: 'Highwall MX-1005 • Ore +5%',

  // Slot 10 — ice
  27103: 'Yeti IH-1001 • Ice −1% cyc',
  22570: 'Yeti IH-1003 • Ice −3% cyc',
  22571: 'Yeti IH-1005 • Ice −5% cyc',
};

/** Short badge name shown on the character card when implant is active. */
export const MINING_IMPLANT_BADGE: Record<number, string> = {
  20700: "Michi's +5%",
  27102: 'MX-1001 +1%',
  22534: 'MX-1003 +3%',
  22535: 'MX-1005 +5%',
  27103: 'IH-1001 −1%cyc',
  22570: 'IH-1003 −3%cyc',
  22571: 'IH-1005 −5%cyc',
};

/**
 * Returns the combined yield multiplier from the given implant type IDs.
 * Implants multiply together (not additive).
 */
export function getImplantYieldMult(implantTypeIds: number[]): number {
  return implantTypeIds.reduce((mult, id) => {
    return MINING_IMPLANTS[id] ? mult * MINING_IMPLANTS[id] : mult;
  }, 1.0);
}
