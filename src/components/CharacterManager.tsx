import { useState, useCallback } from 'react';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import type { ShipProfile, FleetProfile } from '../types';
import { SKILL_IDS } from '../data/skillIds';
import { MINING_IMPLANT_BADGE, SLOT7_IDS, SLOT10_IDS } from '../data/miningImplants';
import { startLogin } from '../services/esi/auth';
import CharacterConfigModal from './CharacterConfigModal';
import { TrashIcon } from './Icons';

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  characters:        StoredAuth[];
  skillsMap:         Record<number, StoredSkills>;
  charImplants:      Record<number, number[]>;
  charBoosters:      Record<number, number>;
  ships:             ShipProfile[];
  assignments:       Record<number, string>;
  onLogout:          (id: number) => void;
  onAssign:          (charId: number, shipProfileId: string) => void;
  onAddFleet:        (f: FleetProfile) => void;
  onSetCharImplants:  (charId: number, implants: number[]) => void;
  onSetBooster:       (charId: number, pct: number) => void;
  onRefreshAllSkills: () => Promise<void>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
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

function shipSummary(ship: ShipProfile): string {
  const parts: string[] = [];
  if (ship.turretsEnabled && ship.turretsPerShip > 0)
    parts.push(`${ship.turretsPerShip} turret${ship.turretsPerShip !== 1 ? 's' : ''}`);
  if (ship.dronesEnabled && ship.droneCount > 0)
    parts.push(`${ship.droneCount} drone${ship.droneCount !== 1 ? 's' : ''}`);
  return parts.join(' + ') || '—';
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function CharacterManager({
  characters, skillsMap, charImplants, charBoosters,
  ships, assignments,
  onLogout, onAssign, onAddFleet,
  onSetCharImplants, onSetBooster, onRefreshAllSkills,
}: Props) {
  const [configCharId, setConfigCharId] = useState<number | null>(null);
  const [refreshing,   setRefreshing]   = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  const handleRefreshAll = useCallback(async () => {
    setRefreshing(true);
    setRefreshError(null);
    try {
      await onRefreshAllSkills();
    } catch (err) {
      setRefreshError(err instanceof Error ? err.message : String(err));
    } finally {
      setRefreshing(false);
    }
  }, [onRefreshAllSkills]);

  const configChar = configCharId !== null
    ? characters.find(c => c.characterId === configCharId) ?? null
    : null;

  // ── Build fleet from assigned ships ────────────────────────────────────────
  function handleBuildFleet() {
    const entries = characters
      .map(c => {
        const shipId = assignments[c.characterId];
        return shipId ? { shipProfileId: shipId, count: 1, charId: c.characterId } : null;
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    if (entries.length === 0) {
      alert('Assign a ship to at least one character first.');
      return;
    }

    const names = characters
      .filter(c => !!assignments[c.characterId])
      .map(c => c.characterName.split(' ')[0]);

    const fleet: FleetProfile = {
      id:    crypto.randomUUID(),
      name:  `${names.join(', ')}'s Fleet`,
      entries,
      boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
    onAddFleet(fleet);
  }

  // ── Empty state ─────────────────────────────────────────────────────────────
  if (characters.length === 0) {
    return (
      <div className="char-no-login">
        <p>No characters logged in yet.</p>
        <button className="btn btn-eve" onClick={() => startLogin()}>+ Login with Eve</button>
      </div>
    );
  }

  const anyAssigned = characters.some(c => !!assignments[c.characterId]);

  return (
    <div>
      {/* Character config modal */}
      {configCharId !== null && configChar && (
        <CharacterConfigModal
          character={configChar}
          skills={skillsMap[configCharId] ?? null}
          implants={charImplants[configCharId] ?? []}
          boosterPct={charBoosters[configCharId] ?? 0}
          onClose={() => setConfigCharId(null)}
          onSetImplants={(imp) => onSetCharImplants(configCharId, imp)}
          onSetBooster={(pct) => onSetBooster(configCharId, pct)}
          assignedShipProfile={ships.find(s => s.id === assignments[configCharId])}
        />
      )}

      {/* Header bar */}
      <div className="panel-header">
        <span className="section-count">
          {characters.length} character{characters.length !== 1 ? 's' : ''}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {anyAssigned && (
            <button className="btn btn-primary btn-sm" onClick={handleBuildFleet}
              title="Create a fleet using each character's assigned ship">
              ⚡ Build Fleet
            </button>
          )}
          <button
            className="btn btn-secondary btn-sm"
            onClick={handleRefreshAll}
            disabled={refreshing}
            title="Re-fetch skills for all characters from ESI"
          >
            {refreshing ? '⟳ Refreshing…' : '↻ Refresh Skills'}
          </button>
          <button className="btn btn-eve btn-sm" onClick={() => startLogin()}>
            + Add Character
          </button>
        </div>
      </div>
      {refreshError && (
        <div className="char-refresh-error" style={{ margin: '4px 0 6px' }}>
          ⚠ {refreshError}
          {refreshError.includes('re-login') && (
            <button className="btn btn-eve btn-sm" onClick={() => startLogin()}>Re-login</button>
          )}
        </div>
      )}

      {/* Character cards */}
      {characters.map((c) => {
        const skills   = skillsMap[c.characterId];
        const assigned = assignments[c.characterId] ?? '';
        const assignedShip = ships.find(s => s.id === assigned);

        const activeImplants   = charImplants[c.characterId] ?? [];
        const ALL_IMPLANT_IDS  = [...SLOT7_IDS, ...SLOT10_IDS];
        const activeImplantIds = ALL_IMPLANT_IDS.filter(id => activeImplants.includes(id));
        const boosterPct       = charBoosters[c.characterId] ?? 0;

        return (
          <div key={c.characterId} className="char-card">

            {/* ── Header row ──────────────────────────────────────────────── */}
            <div className="char-card-header">
              <div
                className="char-card-clickable"
                onClick={() => setConfigCharId(c.characterId)}
                title="Click to view skills, implants & booster"
              >
                <img
                  src={c.portraitUrl}
                  alt={c.characterName}
                  className="char-card-portrait"
                  onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
                />
                <div className="char-card-info">
                  <div className="char-card-name">{c.characterName}</div>
                  <div className="char-card-skills">{skillSummary(skills)}</div>
                  {(activeImplantIds.length > 0 || boosterPct > 0) && (
                    <div className="char-config-badges">
                      {activeImplantIds.map(id => (
                        <span key={id} className="char-config-badge char-config-badge-implant">
                          💉 {MINING_IMPLANT_BADGE[id]}
                        </span>
                      ))}
                      {boosterPct > 0 && (
                        <span className="char-config-badge char-config-badge-booster">
                          ⚗ +{boosterPct}%
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="char-card-actions">
                <button
                  className="btn-icon btn-icon-del"
                  title={`Remove ${c.characterName}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Remove "${c.characterName}"?`)) onLogout(c.characterId);
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>

            {/* ── Ship assignment ──────────────────────────────────────────── */}
            <div className="char-card-assign">
              <label className="char-assign-label">Assigned Ship</label>
              <select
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
              {assignedShip ? (
                <span className="char-assign-summary">{shipSummary(assignedShip)}</span>
              ) : (
                <span className="char-no-skills-hint">Assign a ship from the Ships tab to use this character</span>
              )}
            </div>

          </div>
        );
      })}
    </div>
  );
}
