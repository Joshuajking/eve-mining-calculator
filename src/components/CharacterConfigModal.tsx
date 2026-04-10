import { useEffect, useState } from 'react';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import type { ShipProfile } from '../types';
import { SKILL_IDS, SKILL_DISPLAY, SKILL_BONUS_PER_LEVEL } from '../data/skillIds';
import {
  SLOT7_IDS, SLOT10_IDS,
  MINING_IMPLANTS, MINING_IMPLANT_NAMES,
  getImplantMiningType,
} from '../data/miningImplants';
import { turretType } from '../utils/calculations';

// Skills shown in the modal, grouped
const LASER_SKILLS  = ['Mining', 'Astrogeology', 'MiningBarge', 'Exhumers', 'MiningUpgrades', 'IceHarvesting', 'MiningFrigate', 'DeepCoreMining', 'MiningDestroyer'] as const;
const DRONE_SKILLS  = ['DroneInterfacing', 'MiningDroneOperation', 'MiningDroneSpecialization'] as const;
const CRIT_SKILLS   = ['MiningPrecision', 'MiningExploitation'] as const;
const FLEET_SKILLS  = ['MiningForeman'] as const;
type SkillKey = keyof typeof SKILL_IDS;

interface Props {
  character:           StoredAuth;
  skills:              StoredSkills | null;
  implants:            number[];
  boosterPct:          number;
  onClose:             () => void;
  onSetImplants:       (implants: number[]) => void;
  onSetBooster:        (pct: number) => void;
  /** If provided, implants incompatible with this ship's mining type are greyed out. */
  assignedShipProfile?: ShipProfile;
}

/** Five pip dots showing skill level. */
function SkillPips({ level }: { level: number }) {
  return (
    <span className="skill-pips">
      {Array.from({ length: 5 }, (_, i) => {
        let cls = 'skill-pip ';
        if (i < level) cls += level === 5 ? 'skill-pip-max' : 'skill-pip-filled';
        else           cls += 'skill-pip-empty';
        return <span key={i} className={cls} />;
      })}
    </span>
  );
}

function SkillRow({ name, level }: { name: string; level: number }) {
  const bonus = SKILL_BONUS_PER_LEVEL[name as SkillKey];
  const bonusLabel = (bonus && level > 0) ? `+${(bonus * level * 100).toFixed(0)}%` : null;
  return (
    <div className="skill-row">
      <span className="skill-row-name">{SKILL_DISPLAY[name as SkillKey] ?? name}</span>
      {bonusLabel
        ? <span className="skill-row-bonus">{bonusLabel}</span>
        : <span className="skill-row-bonus skill-row-bonus-empty" />}
      <SkillPips level={level} />
      <span className="skill-row-level">{level}</span>
    </div>
  );
}

// ── Implant group ─────────────────────────────────────────────────────────────
interface ImplantGroupProps {
  label:    string;
  ids:      readonly number[];
  selected: number;   // 0 = none selected
  implants: number[];
  onSetImplants: (imp: number[]) => void;
  /** When provided, implants incompatible with this mining type are greyed out. */
  miningType?: 'ore' | 'ice' | 'gas';
}
function ImplantGroup({ label, ids, selected, implants, onSetImplants, miningType }: ImplantGroupProps) {
  function pick(typeId: number) {
    const without = implants.filter(id => !(ids as readonly number[]).includes(id));
    onSetImplants(typeId === 0 ? without : [...without, typeId]);
  }

  function isIncompatible(typeId: number): boolean {
    if (!miningType) return false;
    const implantType = getImplantMiningType(typeId);
    if (implantType === 'foreman') return false;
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
        >
          None
        </button>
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

export default function CharacterConfigModal({
  character, skills, implants,
  onClose, onSetImplants, assignedShipProfile,
}: Props) {
  const s = skills?.skills ?? {};
  const [now, setNow] = useState(() => Date.now());

  const slot7      = SLOT7_IDS.find(id => implants.includes(id))  ?? 0;
  const slot10     = SLOT10_IDS.find(id => implants.includes(id)) ?? 0;
  const miningType = assignedShipProfile
    ? turretType(assignedShipProfile.turretModuleName)
    : undefined;
  const minutesSinceFetch = skills ? Math.floor((now - skills.fetchedAt) / 60000) : null;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  function handleBackdrop(e: React.MouseEvent) {
    if (e.target === e.currentTarget) onClose();
  }

  return (
    <div className="char-modal-backdrop" onClick={handleBackdrop}>
      <div className="char-modal">
        {/* ── Header ────────────────────────────────────────────── */}
        <div className="char-modal-header">
          <img
            src={character.portraitUrl}
            alt={character.characterName}
            className="char-modal-portrait"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
          <div className="char-modal-title">
            <div className="char-modal-name">{character.characterName}</div>
            {skills && (
              <div className="char-modal-fetched">
                Skills fetched {minutesSinceFetch !== null && minutesSinceFetch < 1
                  ? 'just now'
                  : `${minutesSinceFetch}m ago`}
              </div>
            )}
            {!skills && (
              <div className="char-modal-fetched" style={{ color: 'var(--text-dim)' }}>
                Skills not loaded — re-login to fetch
              </div>
            )}
          </div>
          <button className="char-modal-close" onClick={onClose} title="Close">✕</button>
        </div>

        <div className="char-modal-body">
          {/* ── Mining Skills ───────────────────────────────────── */}
          <div className="char-modal-section-label">Mining Skills</div>
          <div className="skill-group">
            {LASER_SKILLS.map((key) => (
              <SkillRow key={key} name={key} level={s[SKILL_IDS[key]] ?? 0} />
            ))}
          </div>

          <div className="char-modal-section-label" style={{ marginTop: 10 }}>Drone Skills</div>
          <div className="skill-group">
            {DRONE_SKILLS.map((key) => (
              <SkillRow key={key} name={key} level={s[SKILL_IDS[key]] ?? 0} />
            ))}
          </div>

          <div className="char-modal-section-label" style={{ marginTop: 10 }}>Critical Mining Skills</div>
          <div className="skill-group">
            {CRIT_SKILLS.map((key) => (
              <SkillRow key={key} name={key} level={s[SKILL_IDS[key]] ?? 0} />
            ))}
          </div>

          <div className="char-modal-section-label" style={{ marginTop: 10 }}>Fleet Skills</div>
          <div className="skill-group">
            {FLEET_SKILLS.map((key) => (
              <SkillRow key={key} name={key} level={s[SKILL_IDS[key]] ?? 0} />
            ))}
          </div>

          {/* ── Implants ────────────────────────────────────────── */}
          <div className="char-modal-section-label" style={{ marginTop: 14 }}>Implants</div>

          <ImplantGroup
            label="Slot 07"
            ids={SLOT7_IDS}
            selected={slot7}
            implants={implants}
            onSetImplants={onSetImplants}
            miningType={miningType}
          />
          <ImplantGroup
            label="Slot 10"
            ids={SLOT10_IDS}
            selected={slot10}
            implants={implants}
            onSetImplants={onSetImplants}
            miningType={miningType}
          />
        </div>
      </div>
    </div>
  );
}
