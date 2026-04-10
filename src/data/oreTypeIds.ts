/**
 * Maps ore name (as it appears in the EVE survey scanner, lowercase)
 * to the EVE Online type ID used to query market price APIs.
 *
 * Source: EVE SDE / Fuzzwork ore table (https://www.fuzzwork.co.uk/ore/)
 * Station 60003760 = Jita IV-4 (The Forge)
 */
export const ORE_TYPE_IDS: Record<string, number> = {
  // ── Veldspar ────────────────────────────────────────────────────────────────
  'veldspar':               1230,
  'concentrated veldspar':  17470,  'veldspar ii-grade':       17470,
  'dense veldspar':         17471,  'veldspar iii-grade':      17471,

  // ── Scordite ────────────────────────────────────────────────────────────────
  'scordite':               1228,
  'condensed scordite':     17463,  'scordite ii-grade':       17463,
  'massive scordite':       17464,  'scordite iii-grade':      17464,

  // ── Pyroxeres ───────────────────────────────────────────────────────────────
  'pyroxeres':              1224,
  'solid pyroxeres':        17459,  'pyroxeres ii-grade':      17459,
  'viscous pyroxeres':      17460,  'pyroxeres iii-grade':     17460,

  // ── Plagioclase ─────────────────────────────────────────────────────────────
  'plagioclase':            18,
  'azure plagioclase':      17455,  'plagioclase ii-grade':    17455,
  'rich plagioclase':       17456,  'plagioclase iii-grade':   17456,

  // ── Omber ───────────────────────────────────────────────────────────────────
  'omber':                  1227,
  'silvery omber':          17867,  'omber ii-grade':          17867,
  'golden omber':           17868,  'omber iii-grade':         17868,

  // ── Kernite ─────────────────────────────────────────────────────────────────
  'kernite':                20,
  'luminous kernite':       17452,  'kernite ii-grade':        17452,
  'fiery kernite':          17453,  'kernite iii-grade':       17453,

  // ── Jaspet ──────────────────────────────────────────────────────────────────
  'jaspet':                 1226,
  'pure jaspet':            17448,  'jaspet ii-grade':         17448,
  'pristine jaspet':        17449,  'jaspet iii-grade':        17449,

  // ── Hemorphite ──────────────────────────────────────────────────────────────
  'hemorphite':             1231,
  'vivid hemorphite':       17444,  'hemorphite ii-grade':     17444,
  'radiant hemorphite':     17445,  'hemorphite iii-grade':    17445,

  // ── Hedbergite ──────────────────────────────────────────────────────────────
  'hedbergite':             21,
  'vitric hedbergite':      17440,  'hedbergite ii-grade':     17440,
  'glazed hedbergite':      17441,  'hedbergite iii-grade':    17441,

  // ── Spodumain ───────────────────────────────────────────────────────────────
  'spodumain':              19,
  'bright spodumain':       17466,  'spodumain ii-grade':      17466,
  'gleaming spodumain':     17467,  'spodumain iii-grade':     17467,

  // ── Dark Ochre ──────────────────────────────────────────────────────────────
  'dark ochre':             1232,
  'onyx ochre':             17436,  'dark ochre ii-grade':     17436,
  'obsidian ochre':         17437,  'dark ochre iii-grade':    17437,

  // ── Gneiss ──────────────────────────────────────────────────────────────────
  'gneiss':                 1229,
  'iridescent gneiss':      17865,  'gneiss ii-grade':         17865,
  'prismatic gneiss':       17866,  'gneiss iii-grade':        17866,

  // ── Crokite ─────────────────────────────────────────────────────────────────
  'crokite':                1225,
  'sharp crokite':          17432,  'crokite ii-grade':        17432,
  'crystalline crokite':    17433,  'crokite iii-grade':       17433,

  // ── Bistot ──────────────────────────────────────────────────────────────────
  'bistot':                 1223,
  'triclinic bistot':       17428,  'bistot ii-grade':         17428,
  'monoclinic bistot':      17429,  'bistot iii-grade':        17429,

  // ── Arkonor ─────────────────────────────────────────────────────────────────
  'arkonor':                22,
  'crimson arkonor':        17425,  'arkonor ii-grade':        17425,
  'prime arkonor':          17426,  'arkonor iii-grade':       17426,

  // ── Mercoxit ────────────────────────────────────────────────────────────────
  'mercoxit':               11396,
  'magma mercoxit':         17869,  'mercoxit ii-grade':       17869,
  'vitreous mercoxit':      17870,  'mercoxit iii-grade':      17870,

  // ── Gas clouds ──────────────────────────────────────────────────────────────
  // Low-sec gases (Mykoserocin / Cytoserocin)
  'amber mykoserocin':    25268,
  'azure mykoserocin':    25272,
  'celadon mykoserocin':  25279,
  'golden mykoserocin':   25275,
  'lime mykoserocin':     25270,
  'malachite mykoserocin': 25273,
  'vermillion mykoserocin': 25277,
  'viridian mykoserocin': 25274,
  'amber cytoserocin':    25269,
  'azure cytoserocin':    25271,
  'celadon cytoserocin':  25280,
  'golden cytoserocin':   25276,
  'lime cytoserocin':     25278,
  'malachite cytoserocin': 25267,
  'vermillion cytoserocin': 25282,
  'viridian cytoserocin': 25281,
  // Null-sec / wormhole gases (Fullerites)
  'fullerite-c28':        30370,
  'fullerite-c32':        30371,
  'fullerite-c50':        30372,
  'fullerite-c60':        30373,
  'fullerite-c70':        30374,
  'fullerite-c72':        30375,
  'fullerite-c84':        30376,
  'fullerite-c320':       30377,
  'fullerite-c540':       30378,

  // ── Ice ores ────────────────────────────────────────────────────────────────
  'clear icicle':           16262,
  'enriched clear icicle':  17978,
  'glacial mass':           16263,
  'smooth glacial mass':    17977,
  'blue ice':               16264,
  'thick blue ice':         17975,
  'white glaze':            16265,
  'pristine white glaze':   17976,
  'glare crust':            16266,
  'dark glitter':           16267,
  'gelidus':                16268,
  'krystallos':             16269,

  // ── Moon ores – Common ──────────────────────────────────────────────────────
  'cobaltite':              45494,
  'bountiful cobaltite':    46283,
  'shining cobaltite':      46284,
  'euxenite':               45495,
  'bountiful euxenite':     46285,
  'shining euxenite':       46286,
  'titanite':               45496,
  'bountiful titanite':     46287,
  'shining titanite':       46288,
  'scheelite':              45497,
  'bountiful scheelite':    46294,
  'shining scheelite':      46295,

  // ── Moon ores – Uncommon ────────────────────────────────────────────────────
  'otavite':                45498,
  'bountiful otavite':      46296,
  'shining otavite':        46297,
  'sperrylite':             45499,
  'bountiful sperrylite':   46300,
  'shining sperrylite':     46301,
  'vanadinite':             45500,
  'bountiful vanadinite':   46302,
  'shining vanadinite':     46303,
  'chromite':               45501,
  'bountiful chromite':     46304,
  'shining chromite':       46305,

  // ── Moon ores – Rare ────────────────────────────────────────────────────────
  'carnotite':              45502,
  'bountiful carnotite':    46306,
  'shining carnotite':      46307,
  'zircon':                 45503,
  'bountiful zircon':       46308,
  'shining zircon':         46309,
  'pollucite':              45504,
  'bountiful pollucite':    46310,
  'shining pollucite':      46311,
  'cinnabar':               45505,
  'bountiful cinnabar':     46312,
  'shining cinnabar':       46313,

  // ── Moon ores – Exceptional ─────────────────────────────────────────────────
  'xenotime':               45510,
  'bountiful xenotime':     46316,
  'shining xenotime':       46317,
  'ytterbite':              45509,
  'bountiful ytterbite':    46318,
  'shining ytterbite':      46319,
  'monazite':               45511,
  'bountiful monazite':     46314,
  'shining monazite':       46315,
  'loparite':               45512,
  'bountiful loparite':     46320,
  'shining loparite':       46321,
};

/** Returns the EVE type ID for an ore name, or null if unknown. */
export function getOreTypeId(oreName: string): number | null {
  return ORE_TYPE_IDS[oreName.toLowerCase().trim()] ?? null;
}
