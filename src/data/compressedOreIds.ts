/**
 * Maps ore name (lowercase, as shown in EVE survey scanner) to the
 * batch-compressed ore type ID (28xxx series, 100:1 compression ratio).
 *
 * All variants of the same base ore (II-Grade, III-Grade, Triclinic, etc.)
 * compress to the same product — so they all share one type ID here.
 *
 * Ratio: 100 raw units → 1 compressed unit (batch compression)
 * Compressed value = floor(quantity / 100) × Jita sell price
 */
export const COMPRESSION_RATIO = 100;

/** ore name (lowercase) → compressed batch type ID */
export const COMPRESSED_ORE_IDS: Record<string, number> = {
  // Veldspar
  'veldspar': 28432, 'concentrated veldspar': 28432, 'dense veldspar': 28432,
  'veldspar ii-grade': 28432, 'veldspar iii-grade': 28432,

  // Scordite
  'scordite': 28429, 'condensed scordite': 28429, 'massive scordite': 28429,
  'scordite ii-grade': 28429, 'scordite iii-grade': 28429,

  // Pyroxeres
  'pyroxeres': 28424, 'solid pyroxeres': 28424, 'viscous pyroxeres': 28424,
  'pyroxeres ii-grade': 28424, 'pyroxeres iii-grade': 28424,

  // Plagioclase
  'plagioclase': 28422, 'azure plagioclase': 28422, 'rich plagioclase': 28422,
  'plagioclase ii-grade': 28422, 'plagioclase iii-grade': 28422,

  // Omber
  'omber': 28416, 'silvery omber': 28416, 'golden omber': 28416,
  'omber ii-grade': 28416, 'omber iii-grade': 28416,

  // Kernite
  'kernite': 28410, 'luminous kernite': 28410, 'fiery kernite': 28410,
  'kernite ii-grade': 28410, 'kernite iii-grade': 28410,

  // Jaspet
  'jaspet': 28406, 'pure jaspet': 28406, 'pristine jaspet': 28406,
  'jaspet ii-grade': 28406, 'jaspet iii-grade': 28406,

  // Hemorphite
  'hemorphite': 28404, 'vivid hemorphite': 28404, 'radiant hemorphite': 28404,
  'hemorphite ii-grade': 28404, 'hemorphite iii-grade': 28404,

  // Hedbergite
  'hedbergite': 28401, 'vitric hedbergite': 28401, 'glazed hedbergite': 28401,
  'hedbergite ii-grade': 28401, 'hedbergite iii-grade': 28401,

  // Spodumain
  'spodumain': 28420, 'bright spodumain': 28420, 'gleaming spodumain': 28420,
  'spodumain ii-grade': 28420, 'spodumain iii-grade': 28420,

  // Dark Ochre
  'dark ochre': 28394, 'onyx ochre': 28394, 'obsidian ochre': 28394,
  'dark ochre ii-grade': 28394, 'dark ochre iii-grade': 28394,

  // Gneiss
  'gneiss': 28397, 'iridescent gneiss': 28397, 'prismatic gneiss': 28397,
  'gneiss ii-grade': 28397, 'gneiss iii-grade': 28397,

  // Crokite
  'crokite': 28391, 'sharp crokite': 28391, 'crystalline crokite': 28391,
  'crokite ii-grade': 28391, 'crokite iii-grade': 28391,

  // Bistot
  'bistot': 28388, 'triclinic bistot': 28388, 'monoclinic bistot': 28388,
  'bistot ii-grade': 28388, 'bistot iii-grade': 28388,

  // Arkonor
  'arkonor': 28367, 'crimson arkonor': 28367, 'prime arkonor': 28367,
  'arkonor ii-grade': 28367, 'arkonor iii-grade': 28367,

  // Mercoxit
  'mercoxit': 28413, 'magma mercoxit': 28413, 'vitreous mercoxit': 28413,
  'mercoxit ii-grade': 28413, 'mercoxit iii-grade': 28413,
};

export function getCompressedTypeId(oreName: string): number | null {
  return COMPRESSED_ORE_IDS[oreName.toLowerCase().trim()] ?? null;
}
