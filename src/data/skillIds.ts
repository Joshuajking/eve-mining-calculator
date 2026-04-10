// Eve Online skill IDs relevant to mining yield
// Source: Eve Online Static Data Export

export const SKILL_IDS = {
  Mining:                    3386,  // +5% ore yield per level (lasers & strip miners)
  Astrogeology:              3410,  // +5% strip miner yield per level
  MiningUpgrades:            22578, // 5% reduction in CPU penalty of mining upgrade modules per level
  DroneInterfacing:          3442,  // +10% drone damage & yield per level
  MiningDroneOperation:      3438,  // +5% mining drone yield per level
  MiningDroneSpecialization: 22541, // +2% T2 mining drone yield per level
  IceHarvesting:             16281, // 5% reduction in ice harvester cycle time per level
  Exhumers:                  22551, // Hulk/Skiff/Mackinaw ship skill (hull bonus)
  MiningBarge:               17940, // Retriever/Covetor/Procurer ship skill (hull bonus)
  MiningFrigate:             32918, // Venture/Prospect/Endurance ship skill (hull bonus)
  DeepCoreMining:            11395, // Required for deep core miners; -10% Mercoxit cloud chance
  MiningForeman:             22536, // +10% Mining Foreman Burst duration per level
  MiningDirector:            22552, // +10% command burst strength per level (fleet foreman skill)
  // Catalyst expansion (Nov 2025)
  MiningPrecision:           90727, // +10% crit chance per level
  MiningExploitation:        90728, // +5% crit bonus yield per level
  MiningDestroyer:             89241, // Pioneer (ORE mining destroyer) hull skill
  // Ship hull prerequisite skills (also apply yield bonuses)
  ExpeditionFrigates:          33731, // Prospect hull skill; +5% turret yield/level
  IndustrialCommandShips:      28609, // Porpoise/Orca hull skill; +% drone yield/level
  CapitalIndustrialShips:      28374, // Rorqual hull skill; +% drone yield/level
  // Gas
  GasCloudHarvesting:          25544, // -5% gas cloud scoop cycle time per level
} as const;

export type SkillName = keyof typeof SKILL_IDS;

// Human-readable display names
export const SKILL_DISPLAY: Record<SkillName, string> = {
  Mining:                      'Mining',
  Astrogeology:                'Astrogeology',
  MiningUpgrades:              'Mining Upgrades',
  DroneInterfacing:            'Drone Interfacing',
  MiningDroneOperation:        'Mining Drone Operation',
  MiningDroneSpecialization:   'Mining Drone Specialization',
  IceHarvesting:               'Ice Harvesting',
  Exhumers:                    'Exhumers',
  MiningBarge:                 'Mining Barge',
  MiningFrigate:               'Mining Frigate',
  DeepCoreMining:              'Deep Core Mining',
  MiningForeman:               'Mining Foreman',
  MiningDirector:              'Mining Director',
  MiningPrecision:             'Mining Precision',
  MiningExploitation:          'Mining Exploitation',
  MiningDestroyer:             'Mining Destroyer',
  ExpeditionFrigates:          'Expedition Frigates',
  IndustrialCommandShips:      'Industrial Command Ships',
  CapitalIndustrialShips:      'Capital Industrial Ships',
  GasCloudHarvesting:          'Gas Cloud Harvesting',
};

// Bonus per skill level (as a decimal, e.g. 0.05 = 5%)
export const SKILL_BONUS_PER_LEVEL: Partial<Record<SkillName, number>> = {
  Mining:                    0.05,
  Astrogeology:              0.05,
  DroneInterfacing:          0.10,
  MiningDroneOperation:      0.05,
  MiningDroneSpecialization: 0.02,
  IceHarvesting:             0.05,
  MiningForeman:             0.10,
  MiningPrecision:           0.10,
  MiningExploitation:        0.05,
};
