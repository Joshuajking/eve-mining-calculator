import type { StoredAuth, StoredSkills } from '../services/esi/types';
import { SKILL_IDS, SKILL_DISPLAY, SKILL_BONUS_PER_LEVEL } from '../data/skillIds';
import {
  SLOT7_IDS, SLOT10_ORE_IDS, SLOT10_ICE_IDS,
  MINING_IMPLANTS, MINING_IMPLANT_NAMES,
} from '../data/miningImplants';

// Skills shown in the modal, grouped
const LASER_SKILLS  = ['Mining', 'Astrogeology', 'MiningBarge', 'Exhumers', 'MiningUpgrades', 'IceHarvesting'] as const;
const DRONE_SKILLS  = ['DroneInterfacing', 'MiningDroneOperation'] as const;
type SkillKey = keyof typeof SKILL_IDS;

interface Props {
  character:    StoredAuth;
  skills:       StoredSkills | null;
  implants:     number[];
  boosterPct:   number;
  onClose:      () => void;
  onSetImplants:(implants: number[]) => void;
  onSetBooster: (pct: number) => void;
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

// ── Implant group row ─────────────────────────────────────────────────────────
interface ImplantGroupProps {
  label:    string;
  ids:      readonly number[];
  selected: number;   // 0 = none
  implants: number[];
  onSetImplants: (imp: number[]) => void;
}
function ImplantGroup({ label, ids, selected, implants, onSetImplants }: ImplantGroupProps) {
  /** Toggle a slot — remove any existing slot member, add new one (or clear). */
  function pick(typeId: number) {
    const without = implants.filter(id => !(ids as readonly number[]).includes(id));
    onSetImplants(typeId === 0 ? without : [...without, typeId]);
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
        {ids.map((typeId) => (
          <button
            key={typeId}
            className={`implant-pill ${selected === typeId ? 'implant-pill-on' : 'implant-pill-off'}`}
            onClick={() => pick(typeId)}
            title={`×${MINING_IMPLANTS[typeId].toFixed(4)} yield`}
          >
            {MINING_IMPLANT_NAMES[typeId]}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function CharacterConfigModal({
  character, skills, implants, boosterPct,
  onClose, onSetImplants, onSetBooster,
}: Props) {
  const s = skills?.skills ?? {};

  // Current selection per slot
  const slot7     = SLOT7_IDS.find(id => implants.includes(id))         ?? 0;
  const slot10Ore = SLOT10_ORE_IDS.find(id => implants.includes(id))    ?? 0;
  const slot10Ice = SLOT10_ICE_IDS.find(id => implants.includes(id))    ?? 0;

  // Close on backdrop click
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
                Skills fetched {Math.floor((Date.now() - skills.fetchedAt) / 60000) < 1
                  ? 'just now'
                  : `${Math.floor((Date.now() - skills.fetchedAt) / 60000)}m ago`}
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

          {/* ── Implants ────────────────────────────────────────── */}
          <div className="char-modal-section-label" style={{ marginTop: 14 }}>Implants</div>

          <ImplantGroup
            label="Slot 07 • Ore Yield"
            ids={SLOT7_IDS}
            selected={slot7}
            implants={implants}
            onSetImplants={onSetImplants}
          />
          <ImplantGroup
            label="Slot 10 • Ore Yield"
            ids={SLOT10_ORE_IDS}
            selected={slot10Ore}
            implants={implants}
            onSetImplants={onSetImplants}
          />
          <ImplantGroup
            label="Slot 10 • Ice Harvesting"
            ids={SLOT10_ICE_IDS}
            selected={slot10Ice}
            implants={implants}
            onSetImplants={onSetImplants}
          />

          {/* ── Drug Booster ────────────────────────────────────── */}
          <div className="char-modal-section-label" style={{ marginTop: 14 }}>Drug Booster</div>
          <div className="char-booster-row">
            <div className="num-input-row char-booster-input">
              <button type="button" className="step-btn"
                onClick={() => onSetBooster(Math.max(0, boosterPct - 1))}>−</button>
              <input
                type="number"
                value={boosterPct}
                min={0} max={25} step={1}
                onChange={(e) => onSetBooster(Math.max(0, parseFloat(e.target.value) || 0))}
              />
              <button type="button" className="step-btn"
                onClick={() => onSetBooster(Math.min(25, boosterPct + 1))}>+</button>
            </div>
            <span className="char-booster-unit">% yield bonus</span>
          </div>
        </div>
      </div>
    </div>
  );
}
