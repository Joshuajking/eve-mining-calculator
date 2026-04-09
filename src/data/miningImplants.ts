/**
 * Mining yield implants by EVE type ID.
 * yieldMult: multiplier applied to turret + drone yield (e.g. 1.05 = +5%)
 */
export const MINING_IMPLANTS: Record<number, number> = {
  // Slot 10 — Highwall / Michi's
  27175: 1.01,  // Inherent Implants 'Highwall' Mining MX-1001 (+1%)
  27174: 1.03,  // Inherent Implants 'Highwall' Mining MX-1003 (+3%)
  27173: 1.05,  // Inherent Implants 'Highwall' Mining MX-1005 (+5%)
  22535: 1.05,  // Michi's Excavation Augmentor (+5%)
};

/**
 * Returns the combined yield multiplier from all equipped mining implants.
 * Implants multiply together (not additive).
 */
export function getImplantYieldMult(implantTypeIds: number[]): number {
  return implantTypeIds.reduce((mult, id) => {
    return MINING_IMPLANTS[id] ? mult * MINING_IMPLANTS[id] : mult;
  }, 1.0);
}
