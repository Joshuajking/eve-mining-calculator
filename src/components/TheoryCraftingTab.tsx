import { useMemo, useEffect } from 'react';
import type { ShipProfile, FleetProfile, FleetBoost, TheoryChar, TheoryBooster } from '../types';
import type { StoredSkills } from '../services/esi/types';
import { SKILL_IDS, SKILL_DISPLAY, SKILL_BONUS_PER_LEVEL } from '../data/skillIds';
import {
  SLOT7_IDS, SLOT10_IDS,
  MINING_IMPLANTS, MINING_IMPLANT_NAMES,
  getImplantMiningType,
} from '../data/miningImplants';
import { turretType } from '../utils/calculations';
import {
  computeBoostValues, BOOST_SHIP_LABELS,
  BURST_MODULE_LABELS, BURST_MODULES,
  LAUNCHER_TIER_LABELS,
  INDUSTRIAL_CORE_LABELS,
  SHIP_BURST_SKILL,
} from '../data/burstValues';
import type { LauncherTier, IndustrialCoreKey } from '../data/burstValues';

// ── Skill groups ─────────────────────────────────────────────────────────────
const LASER_SKILLS  = ['Mining','Astrogeology','MiningBarge','Exhumers','IceHarvesting',
                       'MiningFrigate','MiningDestroyer','DeepCoreMining'] as const;
const DRONE_SKILLS  = ['DroneInterfacing','MiningDroneOperation','MiningDroneSpecialization'] as const;
const CRIT_SKILLS   = ['MiningPrecision','MiningExploitation'] as const;
const FLEET_SKILLS  = ['MiningForeman'] as const;
type SkillKey = keyof typeof SKILL_IDS;

// Fake charId base — negative so it never collides with real ESI IDs (8-digit positive ints)
const THEORY_ID_BASE = -1000;

// ── EditableSkillRow ──────────────────────────────────────────────────────────
interface EditableSkillRowProps {
  name:     string;
  level:    number;
  onChange: (level: number) => void;
}
function EditableSkillRow({ name, level, onChange }: EditableSkillRowProps) {
  const bonus = SKILL_BONUS_PER_LEVEL[name as SkillKey];
  const bonusLabel = (bonus && level > 0) ? `+${(bonus * level * 100).toFixed(0)}%` : null;
  return (
    <div className="skill-row">
      <span className="skill-row-name">{SKILL_DISPLAY[name as SkillKey] ?? name}</span>
      {bonusLabel
        ? <span className="skill-row-bonus">{bonusLabel}</span>
        : <span className="skill-row-bonus skill-row-bonus-empty" />}
      <span className="skill-pips">
        {Array.from({ length: 5 }, (_, i) => {
          const pipLevel = i + 1;
          const filled   = i < level;
          let cls = 'skill-pip skill-pip-clickable ';
          if (filled) cls += level === 5 ? 'skill-pip-max' : 'skill-pip-filled';
          else        cls += 'skill-pip-empty';
          return (
            <span
              key={i}
              className={cls}
              onClick={() => onChange(level === pipLevel ? pipLevel - 1 : pipLevel)}
              title={`Set to ${pipLevel}`}
            />
          );
        })}
      </span>
      <span className="skill-row-level">{level}</span>
    </div>
  );
}

// ── ImplantGroup (reused from CharacterConfigModal pattern) ───────────────────
interface ImplantGroupProps {
  label:         string;
  ids:           readonly number[];
  selected:      number;
  implants:      number[];
  onSetImplants: (imp: number[]) => void;
  /** When provided, implants incompatible with this mining type are greyed out. */
  miningType?:   'ore' | 'ice' | 'gas';
}
function ImplantGroup({ label, ids, selected, implants, onSetImplants, miningType }: ImplantGroupProps) {
  function pick(typeId: number) {
    const without = implants.filter(id => !(ids as readonly number[]).includes(id));
    onSetImplants(typeId === 0 ? without : [...without, typeId]);
  }

  function isIncompatible(typeId: number): boolean {
    if (!miningType) return false;
    const implantType = getImplantMiningType(typeId);
    if (implantType === 'foreman') return false; // foreman mindlinks are always relevant
    if (miningType === 'ore' && implantType === 'ice') return true;
    if (miningType === 'ice' && implantType === 'ore') return true;
    return false;
  }

  return (
    <div className="implant-group">
      <div className="implant-group-label">{label}</div>
      <div className="char-implants">
        <button
          className={`implant-pill ${selected === 0 ? 'implant-pill-on' : 'implant-pill-off'}`}
          onClick={() => pick(0)}
        >None</button>
        {ids.map((typeId) => {
          const incompatible = isIncompatible(typeId);
          const implantType  = getImplantMiningType(typeId);
          const defaultTitle = MINING_IMPLANTS[typeId] !== 1.0
            ? `×${MINING_IMPLANTS[typeId].toFixed(4)} yield`
            : 'Boosts Mining Foreman Burst (fleet effect)';
          const incompatTitle = miningType === 'ice'
            ? 'Not applicable for ice mining'
            : 'Not applicable for ore mining';
          const title = incompatible
            ? `${MINING_IMPLANT_NAMES[typeId]} — ${incompatTitle}`
            : implantType === 'ice'
              ? `${MINING_IMPLANT_NAMES[typeId]} — reduces ice cycle time`
              : defaultTitle;
          return (
            <button
              key={typeId}
              className={`implant-pill ${selected === typeId ? 'implant-pill-on' : 'implant-pill-off'}${incompatible ? ' implant-pill-incompatible' : ''}`}
              onClick={() => !incompatible && pick(typeId)}
              title={title}
              aria-disabled={incompatible}
            >
              {MINING_IMPLANT_NAMES[typeId]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── TheoryChar card ───────────────────────────────────────────────────────────
interface CharCardProps {
  tc:       TheoryChar;
  ships:    ShipProfile[];
  onChange: (updated: TheoryChar) => void;
  onRemove: () => void;
}

function CharCard({ tc, ships, onChange, onRemove }: CharCardProps) {
  function setSkill(skillName: SkillKey, level: number) {
    const id = SKILL_IDS[skillName];
    const skills = { ...tc.skills, [id]: level };
    onChange({ ...tc, skills });
  }

  function skillLevel(name: SkillKey): number {
    return tc.skills[SKILL_IDS[name]] ?? 0;
  }

  const slot7Selected  = SLOT7_IDS.find(id  => tc.implants.includes(id))  ?? 0;
  const slot10Selected = SLOT10_IDS.find(id => tc.implants.includes(id)) ?? 0;

  // Derive mining type from the selected ship profile's turret module
  const selectedShip = tc.shipProfileId ? ships.find(s => s.id === tc.shipProfileId) : null;
  const miningType   = selectedShip ? turretType(selectedShip.turretModuleName) : undefined;

  return (
    <div className="theory-char-card">
      {/* Header row: name / ship / count / remove */}
      <div className="theory-char-header">
        <input
          className="theory-char-name"
          value={tc.name}
          onChange={(e) => onChange({ ...tc, name: e.target.value })}
          placeholder="Character name"
        />
        <select
          className="theory-ship-select"
          value={tc.shipProfileId ?? ''}
          onChange={(e) => onChange({ ...tc, shipProfileId: e.target.value || null })}
        >
          <option value="">— Pick ship —</option>
          {ships.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <div className="theory-count-stepper">
          <button
            className="stepper-btn"
            onClick={() => onChange({ ...tc, count: Math.max(1, tc.count - 1) })}
            disabled={tc.count <= 1}
          >−</button>
          <span className="stepper-val">{tc.count}</span>
          <button
            className="stepper-btn"
            onClick={() => onChange({ ...tc, count: Math.min(30, tc.count + 1) })}
            disabled={tc.count >= 30}
          >+</button>
        </div>
        <button className="theory-remove-btn" onClick={onRemove} title="Remove character">✕</button>
      </div>

      {/* Skill sections */}
      <div className="theory-skills">
        <div className="char-modal-section-label">Laser / Strip Miner Skills</div>
        <div className="skill-group">
          {LASER_SKILLS.map((k) => (
            <EditableSkillRow key={k} name={k} level={skillLevel(k as SkillKey)} onChange={(l) => setSkill(k as SkillKey, l)} />
          ))}
        </div>

        <div className="char-modal-section-label" style={{ marginTop: 8 }}>Drone Skills</div>
        <div className="skill-group">
          {DRONE_SKILLS.map((k) => (
            <EditableSkillRow key={k} name={k} level={skillLevel(k as SkillKey)} onChange={(l) => setSkill(k as SkillKey, l)} />
          ))}
        </div>

        <div className="char-modal-section-label" style={{ marginTop: 8 }}>Critical Mining Skills</div>
        <div className="skill-group">
          {CRIT_SKILLS.map((k) => (
            <EditableSkillRow key={k} name={k} level={skillLevel(k as SkillKey)} onChange={(l) => setSkill(k as SkillKey, l)} />
          ))}
        </div>

        <div className="char-modal-section-label" style={{ marginTop: 8 }}>Fleet Skills</div>
        <div className="skill-group">
          {FLEET_SKILLS.map((k) => (
            <EditableSkillRow key={k} name={k} level={skillLevel(k as SkillKey)} onChange={(l) => setSkill(k as SkillKey, l)} />
          ))}
        </div>
      </div>

      {/* Implants + booster */}
      <div className="theory-char-extras">
        <ImplantGroup
          label="Slot 7"
          ids={SLOT7_IDS}
          selected={slot7Selected}
          implants={tc.implants}
          onSetImplants={(imp) => onChange({ ...tc, implants: imp })}
          miningType={miningType}
        />
        <ImplantGroup
          label="Slot 10"
          ids={SLOT10_IDS}
          selected={slot10Selected}
          implants={tc.implants}
          onSetImplants={(imp) => onChange({ ...tc, implants: imp })}
          miningType={miningType}
        />
        <div className="theory-booster-row">
          <label className="theory-booster-label">Booster</label>
          <input
            className="theory-booster-input"
            type="number"
            min={0}
            max={100}
            step={1}
            value={tc.boosterPct}
            onChange={(e) => onChange({ ...tc, boosterPct: Math.max(0, Number(e.target.value)) })}
          />
          <span className="theory-booster-unit">%</span>
        </div>
      </div>
    </div>
  );
}

// ── Inline skill pip helper (used by BoostSection) ───────────────────────────
interface SkillPipsInlineProps {
  level:    number;
  disabled: boolean;
  onChange: (level: number) => void;
}
function SkillPipsInline({ level, disabled, onChange }: SkillPipsInlineProps) {
  return (
    <span className="skill-pips">
      {Array.from({ length: 5 }, (_, i) => {
        const pipLevel = i + 1;
        const filled   = i < level;
        let cls = 'skill-pip ';
        if (!disabled) cls += 'skill-pip-clickable ';
        cls += filled ? (level === 5 ? 'skill-pip-max' : 'skill-pip-filled') : 'skill-pip-empty';
        return (
          <span
            key={i}
            className={cls}
            onClick={() => { if (!disabled) onChange(level === pipLevel ? pipLevel - 1 : pipLevel); }}
            title={`Level ${pipLevel}`}
          />
        );
      })}
    </span>
  );
}

// ── Boost ship section ────────────────────────────────────────────────────────
interface BoostSectionProps {
  booster:  TheoryBooster;
  onChange: (b: TheoryBooster) => void;
}

function BoostSection({ booster, onChange }: BoostSectionProps) {
  function setSkill(skillId: number, level: number) {
    onChange({ ...booster, skills: { ...booster.skills, [skillId]: level } });
  }

  // Which skill drives burst strength for the chosen ship
  const shipSkillDef = booster.shipType !== 'none'
    ? SHIP_BURST_SKILL[booster.shipType as 'porpoise' | 'orca' | 'rorqual']
    : null;

  // Mining Foreman drives burst duration (affects uptime; shown for completeness)
  const mfLevel  = booster.skills[SKILL_IDS.MiningForeman] ?? 0;

  // Computed burst result
  const computed = computeBoostValues(booster);
  const burstModule = booster.burstModule !== 'none' ? BURST_MODULES[booster.burstModule] : null;
  const resultLabel = burstModule
    ? burstModule.type === 'cycle'
      ? `${computed.cycleTimeReduction.toFixed(2)}% cycle time reduction`
      : `${computed.residueReduction.toFixed(2)}% residue reduction`
    : null;

  return (
    <div className="theory-boost-section panel">
      <div className="panel-header">
        <h2>Boost Ship</h2>
        <label className="theory-boost-toggle">
          <input
            type="checkbox"
            checked={booster.enabled}
            onChange={(e) => onChange({ ...booster, enabled: e.target.checked })}
          />
          <span>Enabled</span>
        </label>
      </div>

      <div className={`theory-boost-body ${!booster.enabled ? 'theory-boost-disabled' : ''}`}>
        {/* Ship */}
        <div className="theory-boost-row">
          <label>Ship</label>
          <select
            value={booster.shipType}
            onChange={(e) => onChange({ ...booster, shipType: e.target.value as TheoryBooster['shipType'] })}
            disabled={!booster.enabled}
          >
            {(Object.keys(BOOST_SHIP_LABELS) as TheoryBooster['shipType'][]).map((k) => (
              <option key={k} value={k}>{BOOST_SHIP_LABELS[k]}</option>
            ))}
          </select>
        </div>

        {/* Burst launcher tier */}
        <div className="theory-boost-row">
          <label>Launcher</label>
          <select
            value={booster.launcherTier ?? 'ii'}
            onChange={(e) => onChange({ ...booster, launcherTier: e.target.value as LauncherTier })}
            disabled={!booster.enabled}
          >
            {(Object.keys(LAUNCHER_TIER_LABELS) as LauncherTier[]).map((k) => (
              <option key={k} value={k}>{LAUNCHER_TIER_LABELS[k]}</option>
            ))}
          </select>
        </div>

        {/* Burst module (charge) */}
        <div className="theory-boost-row">
          <label>Burst charge</label>
          <select
            value={booster.burstModule}
            onChange={(e) => onChange({ ...booster, burstModule: e.target.value as TheoryBooster['burstModule'] })}
            disabled={!booster.enabled}
          >
            {(Object.keys(BURST_MODULE_LABELS) as TheoryBooster['burstModule'][]).map((k) => (
              <option key={k} value={k}>{BURST_MODULE_LABELS[k]}</option>
            ))}
          </select>
        </div>

        {/* Industrial Core */}
        <div className="theory-boost-row">
          <label>Industrial Core</label>
          <select
            value={booster.industrialCore ?? 'none'}
            onChange={(e) => onChange({ ...booster, industrialCore: e.target.value as IndustrialCoreKey })}
            disabled={!booster.enabled || booster.shipType === 'none'}
          >
            {(Object.keys(INDUSTRIAL_CORE_LABELS) as IndustrialCoreKey[]).map((k) => (
              <option key={k} value={k}>{INDUSTRIAL_CORE_LABELS[k]}</option>
            ))}
          </select>
        </div>

        {/* Hull skill — burst strength */}
        {shipSkillDef && (
          <div className="theory-boost-row">
            <label>{shipSkillDef.label}</label>
            <SkillPipsInline
              level={booster.skills[shipSkillDef.skillId] ?? 0}
              disabled={!booster.enabled}
              onChange={(l) => setSkill(shipSkillDef.skillId, l)}
            />
            <span className="skill-row-level">{booster.skills[shipSkillDef.skillId] ?? 0}</span>
            <span className="theory-boost-skill-note">burst strength +{shipSkillDef.pctPerLevel}%/lvl</span>
          </div>
        )}

        {/* Mining Foreman — burst duration */}
        <div className="theory-boost-row">
          <label>Mining Foreman</label>
          <SkillPipsInline
            level={mfLevel}
            disabled={!booster.enabled}
            onChange={(l) => setSkill(SKILL_IDS.MiningForeman, l)}
          />
          <span className="skill-row-level">{mfLevel}</span>
          <span className="theory-boost-skill-note">burst duration +10%/lvl</span>
        </div>

        {/* Mindlink */}
        <div className="theory-boost-row">
          <label>Mindlink implant</label>
          <label className="theory-boost-toggle">
            <input
              type="checkbox"
              checked={booster.mindlinkSlotted}
              onChange={(e) => onChange({ ...booster, mindlinkSlotted: e.target.checked })}
              disabled={!booster.enabled}
            />
            <span>+25% burst strength &amp; duration</span>
          </label>
        </div>

        {/* Computed result */}
        {booster.enabled && resultLabel && (
          <div className="theory-boost-result">
            → <strong>{resultLabel}</strong>
            {burstModule && <span className="theory-boost-result-note"> (assuming continuous burst coverage)</span>}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Fleet synthesis helpers ───────────────────────────────────────────────────
function theoryBoosterToFleetBoost(b: TheoryBooster): FleetBoost {
  const { cycleTimeReduction, residueReduction } = computeBoostValues(b);
  return {
    active:             b.enabled && b.shipType !== 'none' && b.burstModule !== 'none',
    yieldBonus:         0,
    cycleTimeReduction,
    extraTurrets:       0,
    residueReduction,
  };
}

// ── Main component ────────────────────────────────────────────────────────────
type TheorySession = {
  fleet:     FleetProfile;
  skillsMap: Record<number, StoredSkills>;
  implants:  Record<number, number[]>;
  boosters:  Record<number, number>;
} | null;

interface Props {
  ships:               ShipProfile[];
  theoryChars:         TheoryChar[];
  theoryBooster:       TheoryBooster;
  onUpdateChars:       (chars: TheoryChar[]) => void;
  onUpdateBooster:     (booster: TheoryBooster) => void;
  onSetTheorySession:  (session: TheorySession) => void;
}

export default function TheoryCraftingTab({
  ships, theoryChars, theoryBooster,
  onUpdateChars, onUpdateBooster, onSetTheorySession,
}: Props) {

  function addChar() {
    const newChar: TheoryChar = {
      id:            crypto.randomUUID(),
      name:          `Character ${theoryChars.length + 1}`,
      skills:        {},
      shipProfileId: ships[0]?.id ?? null,
      count:         1,
      implants:      [],
      boosterPct:    0,
    };
    onUpdateChars([...theoryChars, newChar]);
  }

  function updateChar(index: number, updated: TheoryChar) {
    const next = [...theoryChars];
    next[index] = updated;
    onUpdateChars(next);
  }

  function removeChar(index: number) {
    onUpdateChars(theoryChars.filter((_, i) => i !== index));
  }

  // ── Synthesize fleet + skillsMap, push to right-column ResultsTable ─────────
  const theorySession: TheorySession = useMemo(() => {
    const valid = theoryChars.filter(tc => tc.shipProfileId !== null);
    if (valid.length === 0) return null;

    const entries = valid.map((tc, i) => ({
      shipProfileId: tc.shipProfileId!,
      count:         tc.count,
      charId:        THEORY_ID_BASE - i,
    }));

    const fleet: FleetProfile = {
      id:      '__theory__',
      name:    'Theory Fleet',
      entries,
      boost:   theoryBoosterToFleetBoost(theoryBooster),
    };

    return {
      fleet,
      skillsMap: Object.fromEntries(
        valid.map((tc, i) => [THEORY_ID_BASE - i, { skills: tc.skills, fetchedAt: 0 } as StoredSkills])
      ) as Record<number, StoredSkills>,
      implants: Object.fromEntries(
        valid.map((tc, i) => [THEORY_ID_BASE - i, tc.implants])
      ) as Record<number, number[]>,
      boosters: Object.fromEntries(
        valid.map((tc, i) => [THEORY_ID_BASE - i, tc.boosterPct])
      ) as Record<number, number>,
    };
  }, [theoryChars, theoryBooster]);

  // Push updated session to App.tsx right column whenever it changes
  useEffect(() => {
    onSetTheorySession(theorySession);
  }, [theorySession]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear session only on unmount so the right column reverts when switching tabs
  useEffect(() => {
    return () => { onSetTheorySession(null); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="theory-tab">
      {/* ── Mining Characters ─────────────────────────────────────── */}
      <section className="panel theory-chars-panel">
        <div className="panel-header">
          <h2>Mining Characters</h2>
          <button className="btn btn-primary btn-sm" onClick={addChar}>+ Add Character</button>
        </div>

        {theoryChars.length === 0 ? (
          <p className="theory-empty-hint">
            Add a character, set their skills, and assign a ship to see fleet results below.
          </p>
        ) : (
          <div className="theory-chars-list">
            {theoryChars.map((tc, i) => (
              <CharCard
                key={tc.id}
                tc={tc}
                ships={ships}
                onChange={(updated) => updateChar(i, updated)}
                onRemove={() => removeChar(i)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ── Boost Ship ───────────────────────────────────────────── */}
      <BoostSection booster={theoryBooster} onChange={onUpdateBooster} />

      {/* Results appear in the right column (same as other tabs) */}
      {theorySession === null && (
        <p className="theory-empty-hint" style={{ marginTop: 4 }}>
          Assign a ship to at least one character to see results on the right.
        </p>
      )}
    </div>
  );
}
