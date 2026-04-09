import { useState, useCallback } from 'react';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import type { ShipProfile, FleetProfile, CharacterFit } from '../types';
import { SKILL_IDS } from '../data/skillIds';
import { MINING_IMPLANT_BADGE, SLOT7_IDS, SLOT10_IDS } from '../data/miningImplants';
import { startLogin } from '../services/esi/auth';
import FitImporter from './FitImporter';
import CharacterConfigModal from './CharacterConfigModal';
import { BoltIcon, TrashIcon } from './Icons';

// ── Default base form passed to FitImporter ───────────────────────────────────
const BLANK_FORM: Omit<ShipProfile, 'id'> = {
  name: '', shipType: '', cargoSize: 10000,
  residueChance: 27.2, critChance: 100, critBonusYield: 288,
  turretsEnabled: true,  turretsPerShip: 3, yieldPerTurret: 500, turretCycle: 180,
  dronesEnabled:  false, droneCount: 5,     yieldPerDrone:  50,  droneCycle:  60,
  droneResidueChance: 0, droneResidueVolumeMultiplier: 0,
};

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  characters:        StoredAuth[];
  skillsMap:         Record<number, StoredSkills>;
  charImplants:      Record<number, number[]>;
  charBoosters:      Record<number, number>;
  activeCharId:      number | null;
  ships:             ShipProfile[];
  assignments:       Record<number, string>;
  charFits:          Record<number, CharacterFit[]>;
  charSelectedFit:   Record<number, string>;
  onSetActive:       (id: number) => void;
  onLogout:          (id: number) => void;
  onAssign:          (charId: number, shipProfileId: string) => void;
  onAddCharFit:      (charId: number, fit: CharacterFit, ship: ShipProfile) => void;
  onRemoveCharFit:   (charId: number, fitId: string) => void;
  onSelectCharFit:   (charId: number, fitId: string) => void;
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

function yieldSummary(p: Omit<ShipProfile, 'id'>): string {
  const parts: string[] = [];
  if (p.turretsEnabled && p.turretsPerShip > 0)
    parts.push(`${p.turretsPerShip}× ${p.yieldPerTurret.toFixed(0)} m³/cycle`);
  if (p.dronesEnabled && p.droneCount > 0)
    parts.push(`${p.droneCount} drones`);
  return parts.join(' + ') || '—';
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function CharacterManager({
  characters, skillsMap, charImplants, charBoosters,
  activeCharId, ships, assignments,
  charFits, charSelectedFit,
  onSetActive, onLogout, onAssign,
  onAddCharFit, onRemoveCharFit, onSelectCharFit, onAddFleet,
  onSetCharImplants, onSetBooster, onRefreshAllSkills,
}: Props) {
  const [importingCharId, setImportingCharId] = useState<number | null>(null);
  const [configCharId,    setConfigCharId]    = useState<number | null>(null);
  const [refreshing,      setRefreshing]      = useState(false);
  const [refreshError,    setRefreshError]    = useState<string | null>(null);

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

  const importingChar   = importingCharId !== null
    ? characters.find(c => c.characterId === importingCharId) ?? null
    : null;
  const importingSkills = importingCharId !== null
    ? (skillsMap[importingCharId] ?? null)
    : null;

  const configChar = configCharId !== null
    ? characters.find(c => c.characterId === configCharId) ?? null
    : null;

  // ── Build fleet from selected fits ─────────────────────────────────────────
  function handleBuildFleet() {
    const entries = characters
      .map(c => {
        const selId = charSelectedFit[c.characterId];
        const fit   = (charFits[c.characterId] ?? []).find(f => f.id === selId);
        return fit ? { shipProfileId: fit.shipProfileId, count: 1, charId: c.characterId } : null;
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    if (entries.length === 0) {
      alert('Select a fit for at least one character first.');
      return;
    }

    const names = characters
      .filter(c => charSelectedFit[c.characterId])
      .map(c => c.characterName.split(' ')[0]);

    const fleet: FleetProfile = {
      id:    crypto.randomUUID(),
      name:  `${names.join(', ')}'s Fleet`,
      entries,
      boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
    onAddFleet(fleet);
  }

  // ── FitImporter apply callback ──────────────────────────────────────────────
  function handleFitApply(charId: number, charName: string, updated: Omit<ShipProfile, 'id'>) {
    const firstName      = charName.split(' ')[0];
    const shipType       = updated.shipType || 'Ship';
    const existingCount  = (charFits[charId] ?? []).filter(f => f.shipType === shipType).length;
    const suffix         = existingCount > 0 ? ` #${existingCount + 1}` : '';
    const profileName    = `${firstName}'s ${shipType}${suffix}`;
    const profileId      = crypto.randomUUID();
    const fitId          = crypto.randomUUID();

    const newShip: ShipProfile = { ...updated, id: profileId, name: profileName };
    const newFit: CharacterFit = {
      id: fitId, name: profileName, shipType,
      eftText: '', shipProfileId: profileId, createdAt: Date.now(),
    };

    onAddCharFit(charId, newFit, newShip);
    setImportingCharId(null);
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

  const anySelected = characters.some(c => !!charSelectedFit[c.characterId]);

  return (
    <div>
      {/* FitImporter modal */}
      {importingCharId !== null && importingChar && importingSkills && (
        <FitImporter
          skills={importingSkills}
          currentForm={{ ...BLANK_FORM }}
          onApply={(updated) => handleFitApply(importingCharId, importingChar.characterName, updated)}
          onClose={() => setImportingCharId(null)}
        />
      )}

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
        />
      )}

      {/* Header bar */}
      <div className="panel-header">
        <span className="section-count">
          {characters.length} character{characters.length !== 1 ? 's' : ''}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {anySelected && (
            <button className="btn btn-primary btn-sm" onClick={handleBuildFleet}
              title="Create a fleet using each character's selected fit">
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
        const isActive = c.characterId === activeCharId;
        const fits     = charFits[c.characterId] ?? [];
        const selFitId = charSelectedFit[c.characterId] ?? '';

        // Config badges shown on card
        const activeImplants = charImplants[c.characterId] ?? [];
        const ALL_IMPLANT_IDS = [...SLOT7_IDS, ...SLOT10_IDS];
        const activeImplantIds = ALL_IMPLANT_IDS.filter(id => activeImplants.includes(id));
        const boosterPct     = charBoosters[c.characterId] ?? 0;

        // legacy assignment fallback
        const assigned     = assignments[c.characterId] ?? '';
        const assignedShip = ships.find(s => s.id === assigned);

        return (
          <div key={c.characterId} className={`char-card ${isActive ? 'char-card-active' : ''}`}>

            {/* ── Header row: portrait + info (clickable) + action buttons ── */}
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
                  className={`btn-icon btn-icon-bolt ${isActive ? 'btn-icon-bolt-active' : 'btn-icon-bolt-inactive'}`}
                  onClick={(e) => { e.stopPropagation(); if (!isActive) onSetActive(c.characterId); }}
                  title={isActive ? 'Active character' : 'Set as active character'}
                >
                  <BoltIcon size={14} />
                </button>
                <button
                  className="btn-icon btn-icon-del"
                  title={`Remove ${c.characterName} and all their saved fits`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Remove "${c.characterName}" and all their saved fits?`)) onLogout(c.characterId);
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            </div>

            {/* ── Fits list ─────────────────────────────────────────────── */}
            {fits.length > 0 && (
              <div className="char-fits-list">
                {fits.map((fit) => {
                  const profile    = ships.find(s => s.id === fit.shipProfileId);
                  const isSelected = fit.id === selFitId;
                  return (
                    <div
                      key={fit.id}
                      className={`char-fit-row ${isSelected ? 'char-fit-selected' : ''}`}
                      onClick={() => onSelectCharFit(c.characterId, fit.id)}
                    >
                      <input
                        type="radio"
                        name={`fit-select-${c.characterId}`}
                        checked={isSelected}
                        onChange={() => onSelectCharFit(c.characterId, fit.id)}
                        className="char-fit-radio"
                      />
                      <div className="char-fit-info">
                        <span className="char-fit-name">
                          {ships.find(s => s.id === fit.shipProfileId)?.name ?? fit.name}
                        </span>
                        {profile && <span className="char-fit-stats">{yieldSummary(profile)}</span>}
                        {!profile && <span className="char-fit-stats char-fit-missing">profile deleted</span>}
                      </div>
                      <button
                        className="btn btn-danger btn-sm char-fit-del"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (confirm(`Remove fit "${fit.name}"?`)) onRemoveCharFit(c.characterId, fit.id);
                        }}
                        title="Remove this fit"
                      >✕</button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* ── Import Fit / ship assign ───────────────────────────────── */}
            {skills ? (
              <button
                className="btn btn-eve btn-sm char-import-fit-btn"
                onClick={() => setImportingCharId(c.characterId)}
                title={`Paste EFT fit — ${c.characterName}'s skills will be applied`}
              >
                ⬇ {fits.length === 0 ? 'Import Fit' : '+ Add Another Fit'}
              </button>
            ) : (
              <span className="char-no-skills-hint">Log in via ESI to import fits</span>
            )}

            {fits.length === 0 && (
              <div className="char-card-assign">
                <label htmlFor={`assign-${c.characterId}`}>Ship profile:</label>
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
            )}
          </div>
        );
      })}
    </div>
  );
}
