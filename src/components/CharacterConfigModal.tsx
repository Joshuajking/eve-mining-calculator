import type { StoredAuth, StoredSkills } from '../services/esi/types';
import { SKILL_IDS, SKILL_DISPLAY, SKILL_BONUS_PER_LEVEL } from '../data/skillIds';
import { MINING_IMPLANTS, MINING_IMPLANT_NAMES } from '../data/miningImplants';

// Slot 10 implants in display order
const SLOT10_IDS = [27175, 27174, 27173, 22535] as const;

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
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={`skill-pip ${i < level ? 'skill-pip-filled' : 'skill-pip-empty'}`} />
      ))}
    </span>
  );
}

function SkillRow({ name, level }: { name: string; level: number }) {
  const bonus = SKILL_BONUS_PER_LEVEL[name as SkillKey];
  const bonusLabel = (bonus && level > 0) ? `+${(bonus * level * 100).toFixed(0)}%` : null;
  return (
    <div className="skill-row">
      <span className="skill-row-name">{SKILL_DISPLAY[name as SkillKey] ?? name}</span>
      <SkillPips level={level} />
      <span className="skill-row-level">{level}</span>
      {bonusLabel && <span className="skill-row-bonus">{bonusLabel}</span>}
    </div>
  );
}

export default function CharacterConfigModal({
  character, skills, implants, boosterPct,
  onClose, onSetImplants, onSetBooster,
}: Props) {
  const s = skills?.skills ?? {};
  const slot10 = SLOT10_IDS.find((id) => implants.includes(id)) ?? 0;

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

          {/* ── Slot 10 Implant ─────────────────────────────────── */}
          <div className="char-modal-section-label" style={{ marginTop: 14 }}>Slot 10 Implant</div>
          <div className="char-implants">
            <button
              className={`implant-pill ${slot10 === 0 ? 'implant-pill-on' : 'implant-pill-off'}`}
              onClick={() => onSetImplants([])}
            >
              None
            </button>
            {SLOT10_IDS.map((typeId) => (
              <button
                key={typeId}
                className={`implant-pill ${slot10 === typeId ? 'implant-pill-on' : 'implant-pill-off'}`}
                onClick={() => onSetImplants([typeId])}
                title={`+${((MINING_IMPLANTS[typeId] - 1) * 100).toFixed(0)}% yield`}
              >
                {MINING_IMPLANT_NAMES[typeId]}
              </button>
            ))}
          </div>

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
