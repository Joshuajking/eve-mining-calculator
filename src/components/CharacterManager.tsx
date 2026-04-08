import type { StoredAuth, StoredSkills } from '../services/esi/types';
import type { ShipProfile } from '../types';
import { SKILL_IDS } from '../data/skillIds';
import { startLogin } from '../services/esi/auth';

interface Props {
  characters:           StoredAuth[];
  skillsMap:            Record<number, StoredSkills>;
  activeCharId:         number | null;
  ships:                ShipProfile[];
  assignments:          Record<number, string>;   // charId → shipProfileId
  onSetActive:          (id: number) => void;
  onLogout:             (id: number) => void;
  onAssign:             (charId: number, shipProfileId: string) => void;
}

function skillSummary(skills: StoredSkills | undefined): string {
  if (!skills) return 'Skills not loaded';
  const s = skills.skills;
  const mining   = s[SKILL_IDS.Mining]               ?? 0;
  const astro    = s[SKILL_IDS.Astrogeology]          ?? 0;
  const droneInt = s[SKILL_IDS.DroneInterfacing]      ?? 0;
  const droneMn  = s[SKILL_IDS.MiningDroneOperation]  ?? 0;
  const parts: string[] = [];
  if (mining   > 0) parts.push(`Mining ${mining}`);
  if (astro    > 0) parts.push(`Astrogeo ${astro}`);
  if (droneInt > 0) parts.push(`DI ${droneInt}`);
  if (droneMn  > 0) parts.push(`MDO ${droneMn}`);
  return parts.length ? parts.join(' · ') : 'No mining skills';
}

function fetchedAgo(fetchedAt: number): string {
  const diffMs = Date.now() - fetchedAt;
  const mins   = Math.floor(diffMs / 60000);
  if (mins < 1)   return 'just now';
  if (mins < 60)  return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs  < 24)  return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function CharacterManager({
  characters, skillsMap, activeCharId, ships,
  assignments, onSetActive, onLogout, onAssign,
}: Props) {
  if (characters.length === 0) {
    return (
      <div className="char-no-login">
        <p>No characters logged in yet.</p>
        <button className="btn btn-eve" onClick={() => startLogin()}>
          + Login with Eve
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="panel-header">
        <span className="section-count">
          {characters.length} character{characters.length !== 1 ? 's' : ''}
        </span>
        <button className="btn btn-eve btn-sm" onClick={() => startLogin()}>
          + Add Character
        </button>
      </div>

      {characters.map((c) => {
        const skills      = skillsMap[c.characterId];
        const isActive    = c.characterId === activeCharId;
        const assigned    = assignments[c.characterId] ?? '';
        const assignedShip = ships.find((s) => s.id === assigned);

        return (
          <div
            key={c.characterId}
            className={`char-card ${isActive ? 'char-card-active' : ''}`}
          >
            <img
              src={c.portraitUrl}
              alt={c.characterName}
              className="char-card-portrait"
              onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
            />

            <div className="char-card-info">
              <div className="char-card-name">{c.characterName}</div>
              <div className="char-card-skills">
                {skillSummary(skills)}
                {skills && (
                  <span style={{ color: 'var(--text-dim)', marginLeft: 6 }}>
                    · fetched {fetchedAgo(skills.fetchedAt)}
                  </span>
                )}
              </div>

              <div className="char-card-assign">
                <label htmlFor={`assign-${c.characterId}`}>Ship:</label>
                <select
                  id={`assign-${c.characterId}`}
                  className="char-ship-select"
                  value={assigned}
                  onChange={(e) => onAssign(c.characterId, e.target.value)}
                >
                  <option value="">— unassigned —</option>
                  {ships.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}{s.shipType ? ` (${s.shipType})` : ''}
                    </option>
                  ))}
                </select>
                {assignedShip && (
                  <span style={{ fontSize: 10, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {assignedShip.turretsEnabled ? `${assignedShip.turretsPerShip}T` : ''}
                    {assignedShip.turretsEnabled && assignedShip.dronesEnabled ? '+' : ''}
                    {assignedShip.dronesEnabled ? `${assignedShip.droneCount}D` : ''}
                  </span>
                )}
              </div>
            </div>

            <div className="char-card-actions">
              {!isActive && (
                <button
                  className="btn btn-primary btn-sm char-set-active-btn"
                  onClick={() => onSetActive(c.characterId)}
                  title="Set as active character (uses this character's skills for EFT imports)"
                >
                  Set Active
                </button>
              )}
              {isActive && (
                <span className="esi-active-badge" style={{ padding: '2px 6px' }}>active</span>
              )}
              <button
                className="btn btn-danger btn-sm"
                onClick={() => {
                  if (confirm(`Remove character "${c.characterName}"?`)) onLogout(c.characterId);
                }}
                title="Remove character"
              >
                Remove
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
