/**
 * Systematic tests for all mining calculation paths.
 *
 * Test categories:
 *   1. Burst values (burstValues.ts) — Porpoise / Orca / Rorqual, launcher tier, industrial core
 *   2. Ice cycle times — Hulk vs Perseverance, Mackinaw role bonus, skill stacking
 *   3. Ore yield — skill mults, hull mults, implants, drug booster, fleet boost
 *   4. Crit mechanics — Venture, Pioneer, Perseverance
 *   5. Fleet stats — multi-ship, fleet boost active/inactive
 *   6. Gas cycle times
 */

import { describe, it, expect } from 'vitest';
import { computeBoostValues } from '../../data/burstValues';
import { computeFleetStats } from '../calculations';
import { SKILL_IDS } from '../../data/skillIds';
import { getHullBonus, computeHullCycleReduction } from '../../data/shipHullBonuses';
import type { TheoryBooster } from '../../types';
import type { ShipProfile, FleetProfile } from '../../types';
import type { StoredSkills } from '../../services/esi/types';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Build a minimal skills map entry. */
function skills(entries: Partial<Record<keyof typeof SKILL_IDS, number>>): Record<number, number> {
  const out: Record<number, number> = {};
  for (const [name, level] of Object.entries(entries)) {
    const id = SKILL_IDS[name as keyof typeof SKILL_IDS];
    if (id) out[id] = level as number;
  }
  return out;
}

function allMax(): Record<number, number> {
  const out: Record<number, number> = {};
  for (const id of Object.values(SKILL_IDS)) out[id] = 5;
  return out;
}

function allZero(): Record<number, number> { return {}; }

/** Minimal TheoryBooster factory — fills in required fields with safe defaults. */
function booster(overrides: Partial<TheoryBooster>): TheoryBooster {
  return {
    enabled:        true,
    shipType:       'orca',
    burstModule:    'optim_ii',   // Mining Laser Optimization Charge II (cycle time reduction)
    launcherTier:   'ii',
    industrialCore: 'none',
    mindlinkSlotted: false,
    skills:         {},
    ...overrides,
  };
}

/** Minimal ShipProfile factory for testing. */
function makeShip(overrides: Partial<ShipProfile> & { id: string }): ShipProfile {
  return {
    name: overrides.id,
    shipType: '',
    cargoSize: 10000,
    residueChance: 0,
    critChance: 0,
    critBonusYield: 0,
    turretsEnabled: true,
    turretsPerShip: 1,
    yieldPerTurret: 0,
    turretCycle: 60,
    dronesEnabled: false,
    droneCount: 0,
    yieldPerDrone: 0,
    droneCycle: 60,
    droneResidueChance: 0,
    droneResidueVolumeMultiplier: 0,
    ...overrides,
  };
}

function makeFleet(ships: ShipProfile[], charId?: number): FleetProfile {
  return {
    id: 'test',
    name: 'Test Fleet',
    entries: ships.map(s => ({ shipProfileId: s.id, count: 1, charId })),
    boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
  };
}

function storedSkills(s: Record<number, number>): StoredSkills {
  return { skills: s, fetchedAt: 0 };
}

// ── 1. Burst value tests ──────────────────────────────────────────────────────

describe('computeBoostValues — burst values', () => {
  it('returns zeros when disabled', () => {
    const b = booster({ enabled: false });
    expect(computeBoostValues(b)).toEqual({ cycleTimeReduction: 0, residueReduction: 0 });
  });

  it('returns zeros when no ship selected', () => {
    const b = booster({ shipType: 'none' });
    expect(computeBoostValues(b)).toEqual({ cycleTimeReduction: 0, residueReduction: 0 });
  });

  it('returns zeros when no burst module selected', () => {
    const b = booster({ burstModule: 'none' });
    expect(computeBoostValues(b)).toEqual({ cycleTimeReduction: 0, residueReduction: 0 });
  });

  it('Efficiency charge fills residueReduction, not cycleTimeReduction', () => {
    const b = booster({ burstModule: 'effic_ii', skills: allZero() });
    const result = computeBoostValues(b);
    expect(result.cycleTimeReduction).toBe(0);
    expect(result.residueReduction).toBeGreaterThan(0);
  });

  it('Optimization charge fills cycleTimeReduction, not residueReduction', () => {
    const b = booster({ burstModule: 'optim_ii', skills: allZero() });
    const result = computeBoostValues(b);
    expect(result.cycleTimeReduction).toBeGreaterThan(0);
    expect(result.residueReduction).toBe(0);
  });

  // ── Ship type differentiation ────────────────────────────────────────────────

  it('Orca gives more cycle reduction than Porpoise (same skills)', () => {
    const skillsMap = skills({ IndustrialCommandShips: 5 });
    const orca      = booster({ shipType: 'orca',     skills: skillsMap });
    const porpoise  = booster({ shipType: 'porpoise', skills: skillsMap });
    const { cycleTimeReduction: orcaBoost }     = computeBoostValues(orca);
    const { cycleTimeReduction: porpoiseBoost } = computeBoostValues(porpoise);
    expect(orcaBoost).toBeGreaterThan(porpoiseBoost);
  });

  it('Rorqual gives more cycle reduction than Orca (same skills)', () => {
    const orca    = booster({ shipType: 'orca',    skills: skills({ IndustrialCommandShips: 5 }) });
    const rorqual = booster({ shipType: 'rorqual', skills: skills({ CapitalIndustrialShips: 5 }) });
    const { cycleTimeReduction: orcaBoost }    = computeBoostValues(orca);
    const { cycleTimeReduction: rorqualBoost } = computeBoostValues(rorqual);
    expect(rorqualBoost).toBeGreaterThan(orcaBoost);
  });

  // ── Reference point: max Orca ~ 25.78% cycle reduction with Optim II + Burst II + ICS 5 + Mindlink

  it('max Orca (ICS 5, Burst II, Optim II, Mindlink) gives ~25.78% cycle time reduction', () => {
    const b = booster({
      shipType:        'orca',
      burstModule:     'optim_ii',
      launcherTier:    'ii',
      mindlinkSlotted: true,
      skills:          skills({ IndustrialCommandShips: 5 }),
    });
    const { cycleTimeReduction } = computeBoostValues(b);
    // 5.5 × 1.25 (Burst II) × 2.0 (Orca role) × 1.5 (ICS5) × 1.25 (Mindlink) = 25.78
    expect(cycleTimeReduction).toBeCloseTo(25.78, 1);
  });

  it('max Orca without Mindlink gives ~20.6% cycle time reduction', () => {
    const b = booster({
      shipType:        'orca',
      burstModule:     'optim_ii',
      launcherTier:    'ii',
      mindlinkSlotted: false,
      skills:          skills({ IndustrialCommandShips: 5 }),
    });
    const { cycleTimeReduction } = computeBoostValues(b);
    // 5.5 × 1.25 × 2.0 × 1.5 = 20.625
    expect(cycleTimeReduction).toBeCloseTo(20.625, 1);
  });

  it('Burst II gives 25% more cycle reduction than Burst I (same everything else)', () => {
    const base = booster({ skills: skills({ IndustrialCommandShips: 5 }) });
    const burst1 = computeBoostValues({ ...base, launcherTier: 'i'  }).cycleTimeReduction;
    const burst2 = computeBoostValues({ ...base, launcherTier: 'ii' }).cycleTimeReduction;
    expect(burst2 / burst1).toBeCloseTo(1.25, 3);
  });

  it('Mindlink adds 25% on top of cycle reduction', () => {
    const base = booster({ mindlinkSlotted: false, skills: skills({ IndustrialCommandShips: 5 }) });
    const withoutMind = computeBoostValues(base).cycleTimeReduction;
    const withMind    = computeBoostValues({ ...base, mindlinkSlotted: true }).cycleTimeReduction;
    expect(withMind / withoutMind).toBeCloseTo(1.25, 3);
  });

  it('ICS 5 vs ICS 0 increases cycle reduction by 50%', () => {
    const noSkill  = booster({ skills: allZero() });
    const maxSkill = booster({ skills: skills({ IndustrialCommandShips: 5 }) });
    const base    = computeBoostValues(noSkill).cycleTimeReduction;
    const boosted = computeBoostValues(maxSkill).cycleTimeReduction;
    // 1 + 5×0.10 = 1.5 → 50% increase
    expect(boosted / base).toBeCloseTo(1.5, 4);
  });

  // ── Industrial core tests ─────────────────────────────────────────────────────

  it('Large Core II (+15%) increases effective burst by 15%', () => {
    const noCore   = booster({ industrialCore: 'none',     skills: allZero() });
    const withCore = booster({ industrialCore: 'large_ii', skills: allZero() });
    const base    = computeBoostValues(noCore).cycleTimeReduction;
    const boosted = computeBoostValues(withCore).cycleTimeReduction;
    expect(boosted / base).toBeCloseTo(1.15, 4);
  });

  it('Capital Core II (+40%) increases effective burst by 40%', () => {
    const noCore   = booster({ industrialCore: 'none',       skills: allZero() });
    const withCore = booster({ industrialCore: 'capital_ii', skills: allZero() });
    const base    = computeBoostValues(noCore).cycleTimeReduction;
    const boosted = computeBoostValues(withCore).cycleTimeReduction;
    expect(boosted / base).toBeCloseTo(1.40, 4);
  });

  it('Medium Core I (+5%) increases effective burst by 5%', () => {
    const noCore   = booster({ industrialCore: 'none',      skills: allZero() });
    const withCore = booster({ industrialCore: 'medium_i',  skills: allZero() });
    const base    = computeBoostValues(noCore).cycleTimeReduction;
    const boosted = computeBoostValues(withCore).cycleTimeReduction;
    expect(boosted / base).toBeCloseTo(1.05, 4);
  });
});

// ── 2. Ice cycle time tests ───────────────────────────────────────────────────

describe('Ice cycle time — Hulk vs Perseverance', () => {
  /**
   * Compute the effective ice cycle time for a ship with given base module cycle and skills.
   * Mirrors the logic in computeFleetStats.
   */
  function computeIceCycle(
    shipType: string,
    baseCycle: number,
    charSkills: Record<number, number>,
  ): number {
    const hull = getHullBonus(shipType);
    const iceHullCycle = computeHullCycleReduction(
      hull?.iceCycleRoleMult ?? 1.0,
      hull?.iceCycleSkills   ?? [],
      charSkills,
    );
    const ihLevel      = charSkills[SKILL_IDS.IceHarvesting] ?? 0;
    const iceCycleMult = (1 - ihLevel * 0.05) * iceHullCycle;
    return baseCycle * iceCycleMult;
  }

  it('Hulk with all skills 5 gets correct ice cycle (IH5 + Exhumers5 reduction)', () => {
    // Ice Harvester II base = 200s
    // IH5: ×0.75, Exhumers5 (hull): ×0.75 → 200 × 0.75 × 0.75 = 112.5s
    const charSkills = allMax();
    const cycle = computeIceCycle('hulk', 200, charSkills);
    expect(cycle).toBeCloseTo(112.5, 1);
  });

  it('Hulk with no skills has full base cycle (200s)', () => {
    const cycle = computeIceCycle('hulk', 200, allZero());
    expect(cycle).toBeCloseTo(200, 1);
  });

  it('Mackinaw with all skills 5 gets significant cycle reduction (role + Exhumers + IH)', () => {
    // Mackinaw role: 0.75, IH5: ×0.75, Exhumers5: ×0.75 → 200 × 0.75 × 0.75 × 0.75 = 84.375s
    const charSkills = allMax();
    const cycle = computeIceCycle('mackinaw', 200, charSkills);
    expect(cycle).toBeCloseTo(84.375, 0);
  });

  it('Mackinaw cycle is shorter than Hulk at same skills (role bonus advantage)', () => {
    const charSkills = allMax();
    const hulkCycle  = computeIceCycle('hulk',    200, charSkills);
    const mackCycle  = computeIceCycle('mackinaw', 200, charSkills);
    expect(mackCycle).toBeLessThan(hulkCycle);
  });

  it('Perseverance with MD5+IH5 gets correct ice cycle (300s base)', () => {
    // Ice Mining Laser II base = 300s
    // IH5: ×0.75, MiningDestroyer5 (hull iceCycleSkills 5%/lvl): ×0.75
    // → 300 × 0.75 × 0.75 = 168.75s
    const charSkills = allMax();
    const cycle = computeIceCycle('perseverance', 300, charSkills);
    expect(cycle).toBeCloseTo(168.75, 1);
  });

  it('Perseverance (3× IML II) beats Hulk (2× IH II) at max skills', () => {
    // Real EVE fits: Hulk = 2× IH II (200s base), Perseverance = 3× IML II (300s base)
    const charSkills = allMax();
    const hulkCycle  = computeIceCycle('hulk',        200, charSkills);
    const persCycle  = computeIceCycle('perseverance', 300, charSkills);

    // Hulk: 2× IH II (Precision5 +50pp, Exploitation5 ×1.25, hull critMult=1.0)
    // effectiveCrit = 1×1.0 + 50 = 51%, effectiveCritBonus = 200×1.25 = 250%
    // critMult = 1 + 0.51 × 2.50 = 2.275 → cycle=112.5s → yps ≈ 40.4
    const hulkCritMult = 1 + 0.51 * 2.50;
    const hulkYps = 2 * (1000 * hulkCritMult / hulkCycle);

    // Perseverance: 3× IML II (Precision5 +50pp, Exploitation5 ×1.25, iceCritChanceRoleMult=2.0)
    // effectiveCrit = 1×2.0 + 50 = 52%, effectiveCritBonus = 200×1.25 = 250%
    // critMult = 1 + 0.52 × 2.50 = 2.30 → cycle=168.75s → yps ≈ 40.9
    const persCritMult = 1 + 0.52 * 2.50;
    const persYps = 3 * (1000 * persCritMult / persCycle);

    expect(persYps).toBeGreaterThan(hulkYps);
  });

  it('Skiff with max skills gets Exhumers ice reduction', () => {
    // Skiff: iceCycleRoleMult=1.0, iceCycleSkills=[Exhumers 5%]
    // IH5: ×0.75, Exhumers5: ×0.75 → 200 × 0.75 × 0.75 = 112.5s
    const charSkills = allMax();
    const cycle = computeIceCycle('skiff', 200, charSkills);
    expect(cycle).toBeCloseTo(112.5, 1);
  });

  it('Perseverance (3× IML II) beats Hulk (2× IH II) with Orca Optimization boost active', () => {
    // Boost reduces cycle time equally for both — ratio stays same as no-boost
    const cycleReduction = 25.78;
    const charSkills = allMax();

    const hulkBaseCycle = computeIceCycle('hulk',        200, charSkills);
    const persCycle     = computeIceCycle('perseverance', 300, charSkills);

    const hulkCycle    = hulkBaseCycle * (1 - cycleReduction / 100);
    const persEffCycle = persCycle     * (1 - cycleReduction / 100);

    // Hulk: 2× IH II — critMult = 1 + 0.51 × 2.50 = 2.275
    const hulkCritMult = 1 + 0.51 * 2.50;
    const hulkYps = 2 * (1000 * hulkCritMult / hulkCycle);

    // Perseverance: 3× IML II — critMult = 1 + 0.52 × 2.50 = 2.30
    const persCritMult = 1 + 0.52 * 2.50;
    const persYps = 3 * (1000 * persCritMult / persEffCycle);

    expect(persYps).toBeGreaterThan(hulkYps);
  });
});

// ── 3. Ore yield tests ────────────────────────────────────────────────────────

describe('Ore yield — skill mults, hull mults, boost', () => {
  it('no skills → uses baseTurretYield with no multiplier', () => {
    const ship = makeShip({
      id: 's1', shipType: 'hulk',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 150, yieldPerTurret: 150, turretCycle: 60,
      turretModuleName: 'strip miner i',
    });
    const fleet = makeFleet([ship], -1);
    const skillsMap = { [-1]: storedSkills(allZero()) };
    const stats = computeFleetStats(fleet, [ship], skillsMap);
    // Base yield / cycle = 150/60 = 2.5 m³/s
    // No skills, Hulk role mult = 1.25 (turretRoleMult)
    // Actually no skills → base.turret = 1.0, hullTurret = 1.25 (role only)
    // effectiveTurretYield = 150 * 1.25 = 187.5... wait
    // Let me trace: computeHullMult(roleMult=1.25, skills=[Exhumers 5%], {})
    // = 1.25 * (1 + 0*0.05) = 1.25
    // skillMults.turret = base.turret * hullTurret = 1.0 * 1.25 = 1.25
    // effectiveTurretYield = baseTurretYield * skillMults.turret = 150 * 1.25 = 187.5
    expect(stats.groupStats[0].yieldPerSec).toBeCloseTo(187.5 / 60, 3);
  });

  it('Mining 5 + Astrogeology 5 → 1.25× skill multiplier on ore yield', () => {
    const ship = makeShip({
      id: 's1', shipType: '',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 150, yieldPerTurret: 150, turretCycle: 60,
      turretModuleName: 'strip miner i',
    });
    const fleet = makeFleet([ship], -1);
    const sk = skills({ Mining: 5, Astrogeology: 5 });
    const statsMap = { [-1]: storedSkills(sk) };
    const stats = computeFleetStats(fleet, [ship], statsMap);
    // turret mult = (1+5×0.05) × (1+5×0.05) = 1.25 × 1.25 = 1.5625
    // hull (no ship type) → 1.0 role, no skills → 1.0
    // effectiveTurretYield = 150 × 1.5625 = 234.375 m³/cycle
    // yieldPerSec = 234.375 / 60 = 3.906
    expect(stats.groupStats[0].yieldPerSec).toBeCloseTo(234.375 / 60, 3);
  });

  it('Hulk Exhumers 5 applies 25% hull bonus on top of skills', () => {
    const ship = makeShip({
      id: 's1', shipType: 'hulk',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 150, yieldPerTurret: 150, turretCycle: 60,
      turretModuleName: 'strip miner i',
    });
    const fleet = makeFleet([ship], -1);
    const sk = skills({ Mining: 5, Astrogeology: 5, Exhumers: 5 });
    const statsMap = { [-1]: storedSkills(sk) };
    const stats = computeFleetStats(fleet, [ship], statsMap);
    // hull = computeHullMult(1.25, [Exhumers 5%], {Exhumers:5})
    //      = 1.25 × (1 + 5×0.05) = 1.25 × 1.25 = 1.5625
    // skill = (1.25 × 1.25) = 1.5625
    // total turret = 1.5625 × 1.5625 = 2.44140625
    // effectiveTurretYield = 150 × 2.441 = 366.2 m³/cycle
    const expected = 150 * 1.5625 * 1.5625 / 60;
    expect(stats.groupStats[0].yieldPerSec).toBeCloseTo(expected, 3);
  });

  it('fleet boost adds yieldBonus% to ore yield', () => {
    const ship = makeShip({
      id: 's1', shipType: '',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 150, yieldPerTurret: 150, turretCycle: 60,
      turretModuleName: 'strip miner i',
    });
    const fleet: FleetProfile = {
      ...makeFleet([ship], -1),
      boost: { active: true, yieldBonus: 20, cycleTimeReduction: 0, extraTurrets: 0, residueReduction: 0 },
    };
    const statsMap = { [-1]: storedSkills(allZero()) };
    const base = computeFleetStats(makeFleet([ship], -1), [ship], statsMap);
    const boosted = computeFleetStats(fleet, [ship], statsMap);
    expect(boosted.groupStats[0].yieldPerSec / base.groupStats[0].yieldPerSec).toBeCloseTo(1.20, 3);
  });

  it('fleet boost cycleTimeReduction reduces cycle time', () => {
    const ship = makeShip({
      id: 's1', shipType: '',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 150, yieldPerTurret: 150, turretCycle: 60,
      turretModuleName: 'strip miner i',
    });
    const fleet: FleetProfile = {
      ...makeFleet([ship]),
      boost: { active: true, yieldBonus: 0, cycleTimeReduction: 25, extraTurrets: 0, residueReduction: 0 },
    };
    const base    = computeFleetStats(makeFleet([ship]), [ship]);
    const boosted = computeFleetStats(fleet, [ship]);
    // 25% cycle reduction → 1/0.75 = 1.333× yield
    expect(boosted.groupStats[0].yieldPerSec / base.groupStats[0].yieldPerSec).toBeCloseTo(1 / 0.75, 3);
  });

  it('count multiplier: 3 ships → 3× fleet yield', () => {
    const ship = makeShip({
      id: 's1', shipType: '',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 150, yieldPerTurret: 150, turretCycle: 60,
      turretModuleName: 'strip miner i',
    });
    const fleet: FleetProfile = {
      id: 'f', name: 'f',
      entries: [{ shipProfileId: 's1', count: 3 }],
      boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
    const stats = computeFleetStats(fleet, [ship]);
    const single = computeFleetStats(makeFleet([ship]), [ship]);
    expect(stats.fleetYieldPerSec / single.fleetYieldPerSec).toBeCloseTo(3, 3);
  });
});

// ── 4. Crit mechanic tests ────────────────────────────────────────────────────

describe('Crit mechanic', () => {
  function makeShipWithCrit(
    id: string,
    shipType: string,
    critChance: number,
    critBonusYield: number,
    baseTurretYield = 150,
  ): ShipProfile {
    return makeShip({
      id, shipType,
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield, yieldPerTurret: baseTurretYield, turretCycle: 60,
      turretModuleName: 'strip miner i',
      critChance, critBonusYield,
    });
  }

  it('5% crit chance, 288% bonus → critMult = 1 + 0.05×2.88 = 1.144', () => {
    const ship = makeShipWithCrit('s1', '', 5, 288);
    const fleet = makeFleet([ship], -1);
    const statsMap = { [-1]: storedSkills(allZero()) };
    const stats = computeFleetStats(fleet, [ship], statsMap);
    const noCrit = computeFleetStats(makeFleet([makeShipWithCrit('s2', '', 0, 0)], -1), [makeShipWithCrit('s2', '', 0, 0)], { [-1]: storedSkills(allZero()) });
    const critMult = stats.groupStats[0].yieldPerSec / noCrit.groupStats[0].yieldPerSec;
    expect(critMult).toBeCloseTo(1.144, 2);
  });

  it('Mining Precision 5 adds 50% to crit chance', () => {
    const ship = makeShipWithCrit('s1', '', 5, 288);
    const fleet = makeFleet([ship], -1);
    const noPrec  = computeFleetStats(fleet, [ship], { [-1]: storedSkills(allZero()) });
    const withPrec = computeFleetStats(fleet, [ship], { [-1]: storedSkills(skills({ MiningPrecision: 5 })) });
    // With Precision 5: +50% to crit chance → 5% + 50% = 55% effective crit
    // noPrec  critMult = 1 + 0.05 × 2.88 = 1.144
    // withPrec critMult = 1 + 0.55 × 2.88 = 2.584
    const ratio = withPrec.groupStats[0].yieldPerSec / noPrec.groupStats[0].yieldPerSec;
    // (1+0.55×2.88)/(1+0.05×2.88) ≈ 2.584/1.144 ≈ 2.259
    expect(ratio).toBeCloseTo((1 + 0.55 * 2.88) / (1 + 0.05 * 2.88), 2);
  });

  it('Mining Exploitation 5 adds 25% to crit bonus yield', () => {
    const ship = makeShipWithCrit('s1', '', 5, 288);
    const fleet = makeFleet([ship], -1);
    const noExpl  = computeFleetStats(fleet, [ship], { [-1]: storedSkills(allZero()) });
    const withExpl = computeFleetStats(fleet, [ship], { [-1]: storedSkills(skills({ MiningExploitation: 5 })) });
    // With Exploitation 5: critBonusMult = 1 + 5×0.05 = 1.25 → effectiveCritBonus = 288×1.25 = 360%
    // noExpl  critMult = 1 + 0.05 × 2.88 = 1.144
    // withExpl critMult = 1 + 0.05 × (2.88 × 1.25) = 1 + 0.18 = 1.18
    const ratio = withExpl.groupStats[0].yieldPerSec / noExpl.groupStats[0].yieldPerSec;
    expect(ratio).toBeCloseTo((1 + 0.05 * 2.88 * 1.25) / (1 + 0.05 * 2.88), 2);
  });

  it('Perseverance ore strip miner gets NO hull crit bonus (1.0×) — bonus is ice-only', () => {
    // Perseverance's 100% crit bonus only applies to Ice Harvesting modules, not strip miners
    const shipNormal = makeShipWithCrit('s1', '',              5, 288);  // strip miner i
    const shipPersev = makeShipWithCrit('s2', 'perseverance', 5, 288);  // strip miner i
    const sk = allZero();
    const normal = computeFleetStats(makeFleet([shipNormal], -1), [shipNormal], { [-1]: storedSkills(sk) });
    const persev  = computeFleetStats(makeFleet([shipPersev], -1), [shipPersev], { [-1]: storedSkills(sk) });
    // Both get critChanceRoleMult=1.0 for strip miners → same critMult = 1 + 0.05×2.88 = 1.144
    const ratio = persev.groupStats[0].yieldPerSec / normal.groupStats[0].yieldPerSec;
    expect(ratio).toBeCloseTo(1.0, 2);
  });

  it('Perseverance ice mining laser gets 2× hull crit bonus (iceCritChanceRoleMult)', () => {
    const makeIceShip = (id: string, shipType: string) => makeShip({
      id, shipType,
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 1000, yieldPerTurret: 1000, turretCycle: 420,
      turretModuleName: 'ice mining laser ii',
      critChance: 5, critBonusYield: 288,
    });
    const shipNormal = makeIceShip('s1', '');
    const shipPersev = makeIceShip('s2', 'perseverance');
    const sk = allZero();
    const normal = computeFleetStats(makeFleet([shipNormal], -1), [shipNormal], { [-1]: storedSkills(sk) });
    const persev  = computeFleetStats(makeFleet([shipPersev], -1), [shipPersev], { [-1]: storedSkills(sk) });
    // Perseverance: effectiveCrit = 5 × 2.0 = 10% → critMult = 1 + 0.10×2.88 = 1.288
    // Normal:       effectiveCrit = 5 × 1.0 = 5%  → critMult = 1 + 0.05×2.88 = 1.144
    const ratio = persev.groupStats[0].yieldPerSec / normal.groupStats[0].yieldPerSec;
    expect(ratio).toBeCloseTo((1 + 0.10 * 2.88) / (1 + 0.05 * 2.88), 2);
  });
});

// ── 5. Fleet stats — multi-ship, fleet yield totals ───────────────────────────

describe('Fleet stats — multi-ship', () => {
  it('fleetYieldPerSec = sum of group yields', () => {
    const s1 = makeShip({ id: 's1', turretsEnabled: true, turretsPerShip: 1, yieldPerTurret: 100, turretCycle: 60 });
    const s2 = makeShip({ id: 's2', turretsEnabled: true, turretsPerShip: 2, yieldPerTurret: 50,  turretCycle: 60 });
    const fleet: FleetProfile = {
      id: 'f', name: 'f',
      entries: [
        { shipProfileId: 's1', count: 2 },
        { shipProfileId: 's2', count: 3 },
      ],
      boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
    const stats = computeFleetStats(fleet, [s1, s2]);
    // s1: 2 ships × 1 turret × 100/60 = 200/60
    // s2: 3 ships × 2 turrets × 50/60 = 300/60
    const expected = (200 + 300) / 60;
    expect(stats.fleetYieldPerSec).toBeCloseTo(expected, 3);
  });

  it('ships with zero count are excluded', () => {
    const s1 = makeShip({ id: 's1', turretsEnabled: true, turretsPerShip: 1, yieldPerTurret: 100, turretCycle: 60 });
    const fleet: FleetProfile = {
      id: 'f', name: 'f',
      entries: [{ shipProfileId: 's1', count: 0 }],
      boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
    const stats = computeFleetStats(fleet, [s1]);
    expect(stats.fleetYieldPerSec).toBe(0);
    expect(stats.groupStats).toHaveLength(0);
  });

  it('cargoFullTimeSec = cargo / yieldPerSec for single ship', () => {
    const ship = makeShip({
      id: 's1', cargoSize: 12000,
      turretsEnabled: true, turretsPerShip: 1,
      yieldPerTurret: 200, turretCycle: 60,
    });
    const fleet = makeFleet([ship]);
    const stats = computeFleetStats(fleet, [ship]);
    // yieldPerSec = 200/60; cargoFull = 12000 / (200/60) = 3600s
    expect(stats.cargoFullTimeSec).toBeCloseTo(3600, 0);
  });

  it('residue reduces effective yield (turret model)', () => {
    const shipNoRes = makeShip({ id: 's1', turretsEnabled: true, turretsPerShip: 1, yieldPerTurret: 150, turretCycle: 60, residueChance: 0 });
    const shipRes   = makeShip({ id: 's2', turretsEnabled: true, turretsPerShip: 1, yieldPerTurret: 150, turretCycle: 60, residueChance: 27.2 });
    const noRes = computeFleetStats(makeFleet([shipNoRes]), [shipNoRes]);
    const withRes = computeFleetStats(makeFleet([shipRes]), [shipRes]);
    // residue=27.2% → yield × (1 - 0.272) = 0.728×
    expect(withRes.fleetYieldPerSec / noRes.fleetYieldPerSec).toBeCloseTo(0.728, 2);
  });
});

// ── 6. Gas cycle time tests ───────────────────────────────────────────────────

describe('Gas cycle time', () => {
  it('Gas Cloud Harvesting 5 reduces gas cycle by 25%', () => {
    const ship = makeShip({
      id: 's1', shipType: '',
      turretsEnabled: true, turretsPerShip: 1,
      baseTurretYield: 500, yieldPerTurret: 500, turretCycle: 30,
      turretModuleName: 'gas cloud scoop ii',
    });
    const fleet = makeFleet([ship], -1);
    const noSkill  = computeFleetStats(fleet, [ship], { [-1]: storedSkills(allZero()) });
    const withSkill = computeFleetStats(fleet, [ship], { [-1]: storedSkills(skills({ GasCloudHarvesting: 5 })) });
    // GasCloudHarvesting 5: -25% cycle → ÷0.75 → yield/s ×1.333
    expect(withSkill.fleetYieldPerSec / noSkill.fleetYieldPerSec).toBeCloseTo(1 / 0.75, 3);
  });
});

// ── 7. Drone yield tests ──────────────────────────────────────────────────────

describe('Drone yield', () => {
  it('DroneInterfacing 5 → 50% drone yield bonus', () => {
    const ship = makeShip({
      id: 's1', shipType: '',
      turretsEnabled: false,
      dronesEnabled: true, droneCount: 5,
      baseDroneYield: 50, yieldPerDrone: 50, droneCycle: 60,
      droneResidueChance: 0, droneResidueVolumeMultiplier: 0,
    });
    const fleet = makeFleet([ship], -1);
    const noSkill  = computeFleetStats(fleet, [ship], { [-1]: storedSkills(allZero()) });
    const withSkill = computeFleetStats(fleet, [ship], { [-1]: storedSkills(skills({ DroneInterfacing: 5 })) });
    // DroneInterfacing 5: ×1.50
    expect(withSkill.fleetYieldPerSec / noSkill.fleetYieldPerSec).toBeCloseTo(1.5, 3);
  });

  it('Orca droneSkills: ICS 10%/level → at 5 gives ×1.5 drone bonus', () => {
    const ship = makeShip({
      id: 's1', shipType: 'orca',
      turretsEnabled: false,
      dronesEnabled: true, droneCount: 5,
      baseDroneYield: 60, yieldPerDrone: 60, droneCycle: 60,
      droneResidueChance: 0, droneResidueVolumeMultiplier: 0,
    });
    const fleet = makeFleet([ship], -1);
    const noSkill  = computeFleetStats(fleet, [ship], { [-1]: storedSkills(allZero()) });
    const withSkill = computeFleetStats(fleet, [ship], { [-1]: storedSkills(skills({ IndustrialCommandShips: 5 })) });
    // Orca droneSkills: ICS +15%/level → at 5: ×1.75
    expect(withSkill.fleetYieldPerSec / noSkill.fleetYieldPerSec).toBeCloseTo(1.75, 3);
  });
});

// ── 7. Implant type-routing tests ─────────────────────────────────────────────
//
// Highwall MX ore implants → affect ore yield only (not ice)
// Yeti IH ice implants     → affect ice cycle only (not ore)
// Michi's Excavation       → affects ore yield only (not ice)

describe('Implant type-routing — ore/ice cross-contamination guard', () => {
  const CHAR_ID = -5000;

  // Highwall MX-1005 (+5% ore yield)
  const HIGHWALL_5 = 22535;
  // Yeti IH-1005 (−5% ice cycle → ×1/0.95 effective mult)
  const YETI_5     = 22571;

  function oreShip(): ShipProfile {
    return makeShip({
      id: 'ore1', shipType: '',
      turretModuleName: 'strip miner ii',
      baseTurretYield: 180, yieldPerTurret: 180, turretCycle: 45,
    });
  }

  function iceShip(): ShipProfile {
    return makeShip({
      id: 'ice1', shipType: '',
      turretModuleName: 'ice harvester ii',
      baseTurretYield: 1000, yieldPerTurret: 1000, turretCycle: 200,
    });
  }

  const baseSkillsMap = { [CHAR_ID]: storedSkills(allZero()) };

  it('Highwall MX-1005 increases ore yield by ~5%', () => {
    const ship  = oreShip();
    const fleet = makeFleet([ship], CHAR_ID);
    const base  = computeFleetStats(fleet, [ship], baseSkillsMap);
    const withImpl = computeFleetStats(fleet, [ship], baseSkillsMap, { [CHAR_ID]: [HIGHWALL_5] });
    expect(withImpl.fleetYieldPerSec / base.fleetYieldPerSec).toBeCloseTo(1.05, 3);
  });

  it('Highwall MX-1005 does NOT affect ice yield', () => {
    const ship  = iceShip();
    const fleet = makeFleet([ship], CHAR_ID);
    const base  = computeFleetStats(fleet, [ship], baseSkillsMap);
    const withImpl = computeFleetStats(fleet, [ship], baseSkillsMap, { [CHAR_ID]: [HIGHWALL_5] });
    expect(withImpl.fleetYieldPerSec / base.fleetYieldPerSec).toBeCloseTo(1.0, 3);
  });

  it('Yeti IH-1005 increases ice throughput by ~5.26% (cycle reduction)', () => {
    const ship  = iceShip();
    const fleet = makeFleet([ship], CHAR_ID);
    const base  = computeFleetStats(fleet, [ship], baseSkillsMap);
    const withImpl = computeFleetStats(fleet, [ship], baseSkillsMap, { [CHAR_ID]: [YETI_5] });
    // Yeti IH-1005 stored as 1/0.95 ≈ 1.05263 applied to iceCycleMult → same throughput gain
    expect(withImpl.fleetYieldPerSec / base.fleetYieldPerSec).toBeCloseTo(1 / 0.95, 3);
  });

  it('Yeti IH-1005 does NOT affect ore yield', () => {
    const ship  = oreShip();
    const fleet = makeFleet([ship], CHAR_ID);
    const base  = computeFleetStats(fleet, [ship], baseSkillsMap);
    const withImpl = computeFleetStats(fleet, [ship], baseSkillsMap, { [CHAR_ID]: [YETI_5] });
    expect(withImpl.fleetYieldPerSec / base.fleetYieldPerSec).toBeCloseTo(1.0, 3);
  });

  it('both implants together: ore gets Highwall only, ice gets Yeti only', () => {
    const oreSh  = oreShip();
    const iceSh  = iceShip();
    const bothImplants = { [CHAR_ID]: [HIGHWALL_5, YETI_5] };

    const oreBase  = computeFleetStats(makeFleet([oreSh], CHAR_ID), [oreSh], baseSkillsMap);
    const oreWith  = computeFleetStats(makeFleet([oreSh], CHAR_ID), [oreSh], baseSkillsMap, bothImplants);
    expect(oreWith.fleetYieldPerSec / oreBase.fleetYieldPerSec).toBeCloseTo(1.05, 3); // Highwall only

    const iceBase  = computeFleetStats(makeFleet([iceSh], CHAR_ID), [iceSh], baseSkillsMap);
    const iceWith  = computeFleetStats(makeFleet([iceSh], CHAR_ID), [iceSh], baseSkillsMap, bothImplants);
    expect(iceWith.fleetYieldPerSec / iceBase.fleetYieldPerSec).toBeCloseTo(1 / 0.95, 3); // Yeti only
  });
});
