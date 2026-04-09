import { useState } from 'react';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import type { ShipProfile, FleetProfile, CharacterFit } from '../types';
import { SKILL_IDS } from '../data/skillIds';
import { startLogin } from '../services/esi/auth';
import { MINING_IMPLANTS, MINING_IMPLANT_NAMES } from '../data/miningImplants';

// Slot 10 implants in display order (None option handled separately)
const SLOT10_IDS = [27175, 27174, 27173, 22535] as const;
import FitImporter from './FitImporter';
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
  characters:       StoredAuth[];
  skillsMap:        Record<number, StoredSkills>;
  charImplants:     Record<number, number[]>;
  charBoosters:     Record<number, number>;
  activeCharId:     number | null;
  ships:            ShipProfile[];
  assignments:      Record<number, string>;
  charFits:         Record<number, CharacterFit[]>;
  charSelectedFit:  Record<number, string>;
  onSetActive:      (id: number) => void;
  onLogout:         (id: number) => void;
  onAssign:         (charId: number, shipProfileId: string) => void;
  onAddCharFit:     (charId: number, fit: CharacterFit, ship: ShipProfile) => void;
  onRemoveCharFit:  (charId: number, fitId: string) => void;
  onSelectCharFit:  (charId: number, fitId: string) => void;
  onAddFleet:       (f: FleetProfile) => void;
  onSetCharImplants:(charId: number, implants: number[]) => void;
  onSetBooster:     (charId: number, pct: number) => void;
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
  onSetCharImplants, onSetBooster,
}: Props) {
  // Which character's FitImporter is open
  const [importingCharId, setImportingCharId] = useState<number | null>(null);

  const importingChar   = importingCharId !== null
    ? characters.find(c => c.characterId === importingCharId) ?? null
    : null;
  const importingSkills = importingCharId !== null
    ? (skillsMap[importingCharId] ?? null)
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

    const names  = characters
      .filter(c => charSelectedFit[c.characterId])
      .map(c => c.characterName.split(' ')[0]);

    const fleet: FleetProfile = {
      id:      crypto.randomUUID(),
      name:    `${names.join(', ')}'s Fleet`,
      entries,
      boost:   { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
    onAddFleet(fleet);
  }

  // ── FitImporter apply callback ──────────────────────────────────────────────
  function handleFitApply(charId: number, charName: string, updated: Omit<ShipProfile, 'id'>) {
    const firstName   = charName.split(' ')[0];
    const shipType    = updated.shipType || 'Ship';
    const existingCount = (charFits[charId] ?? [])
      .filter(f => f.shipType === shipType).length;
    const suffix      = existingCount > 0 ? ` #${existingCount + 1}` : '';
    const profileName = `${firstName}'s ${shipType}${suffix}`;

    const profileId = crypto.randomUUID();
    const fitId     = crypto.randomUUID();

    const newShip: ShipProfile = { ...updated, id: profileId, name: profileName };
    const newFit: CharacterFit = {
      id:            fitId,
      name:          profileName,
      shipType,
      eftText:       '',           // FitImporter doesn't expose raw text via onApply
      shipProfileId: profileId,
      createdAt:     Date.now(),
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
      {/* FitImporter modal — per-character skills */}
      {importingCharId !== null && importingChar && importingSkills && (
        <FitImporter
          skills={importingSkills}
          currentForm={{ ...BLANK_FORM }}
          onApply={(updated) => handleFitApply(importingCharId, importingChar.characterName, updated)}
          onClose={() => setImportingCharId(null)}
        />
      )}

      {/* Header bar */}
      <div className="panel-header">
        <span className="section-count">
          {characters.length} character{characters.length !== 1 ? 's' : ''}
        </span>
        <div style={{ display: 'flex', gap: 6 }}>
          {anySelected && (
            <button
              className="btn btn-primary btn-sm"
              onClick={handleBuildFleet}
              title="Create a fleet using each character's selected fit"
            >
              ⚡ Build Fleet
            </button>
          )}
          <button className="btn btn-eve btn-sm" onClick={() => startLogin()}>
            + Add Character
          </button>
        </div>
      </div>

      {/* Character cards */}
      {characters.map((c) => {
        const skills    = skillsMap[c.characterId];
        const hasSkills = !!skills;
        const isActive  = c.characterId === activeCharId;
        const fits      = charFits[c.characterId] ?? [];
        const selFitId  = charSelectedFit[c.characterId] ?? '';

        const activeImplants = charImplants[c.characterId] ?? [];
        // Which slot 10 implant is selected (0 = none)
        const slot10Selected = SLOT10_IDS.find((id) => activeImplants.includes(id)) ?? 0;
        const boosterPct     = charBoosters[c.characterId] ?? 0;

        // legacy assignment fallback (used before fits were introduced)
        const assigned     = assignments[c.characterId] ?? '';
        const assignedShip = ships.find(s => s.id === assigned);

        return (
          <div key={c.characterId} className={`char-card ${isActive ? 'char-card-active' : ''}`}>
            {/* Portrait */}
            <img
              src={c.portraitUrl}
              alt={c.characterName}
              className="char-card-portrait"
              onError={(e) => { (e.target as HTMLImageElement).src = ''; }}
            />

            {/* Info column */}
            <div className="char-card-info">
              <div className="char-card-name">{c.characterName}</div>
              <div className="char-card-skills">
                {skillSummary(skills)}
                {skills && (
                  <span style={{ color: 'var(--text-dim)', marginLeft: 6 }}>
                    · fetched {Math.floor((Date.now() - skills.fetchedAt) / 60000) < 1
                      ? 'just now'
                      : `${Math.floor((Date.now() - skills.fetchedAt) / 60000)}m ago`}
                  </span>
                )}
              </div>

              {/* ── Slot 10 implant ──────────────────────────────────── */}
              <div className="char-implants">
                <span className="char-implants-label">Slot 10:</span>
                {/* None option */}
                <button
                  className={`implant-pill ${slot10Selected === 0 ? 'implant-pill-on' : 'implant-pill-off'}`}
                  onClick={() => onSetCharImplants(c.characterId, [])}
                  title="No slot 10 implant"
                >
                  None
                </button>
                {SLOT10_IDS.map((typeId) => (
                  <button
                    key={typeId}
                    className={`implant-pill ${slot10Selected === typeId ? 'implant-pill-on' : 'implant-pill-off'}`}
                    onClick={() => onSetCharImplants(c.characterId, [typeId])}
                    title={`${MINING_IMPLANT_NAMES[typeId]} — +${((MINING_IMPLANTS[typeId] - 1) * 100).toFixed(0)}% yield`}
                  >
                    {MINING_IMPLANT_NAMES[typeId]}
                  </button>
                ))}
              </div>

              {/* ── Drug booster ─────────────────────────────────────── */}
              <div className="char-booster-row">
                <span className="char-booster-label">Drug booster:</span>
                <div className="num-input-row char-booster-input">
                  <button type="button" className="step-btn"
                    onClick={() => onSetBooster(c.characterId, Math.max(0, boosterPct - 1))}>−</button>
                  <input
                    type="number"
                    value={boosterPct}
                    min={0}
                    max={25}
                    step={1}
                    onChange={(e) => onSetBooster(c.characterId, Math.max(0, parseFloat(e.target.value) || 0))}
                  />
                  <button type="button" className="step-btn"
                    onClick={() => onSetBooster(c.characterId, Math.min(25, boosterPct + 1))}>+</button>
                </div>
                <span className="char-booster-unit">%</span>
              </div>

              {/* ── Fits list ────────────────────────────────────────── */}
              {fits.length > 0 && (
                <div className="char-fits-list">
                  {fits.map((fit) => {
                    const profile = ships.find(s => s.id === fit.shipProfileId);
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
                          {profile && (
                            <span className="char-fit-stats">{yieldSummary(profile)}</span>
                          )}
                          {!profile && (
                            <span className="char-fit-stats char-fit-missing">profile deleted</span>
                          )}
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

              {/* Add fit button */}
              {hasSkills ? (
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

              {/* Legacy ship assign (shown only when no fits yet) */}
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

            {/* Action buttons */}
            <div className="char-card-actions">
              <button
                className={`btn-icon btn-icon-bolt ${isActive ? 'btn-icon-bolt-active' : 'btn-icon-bolt-inactive'}`}
                onClick={() => { if (!isActive) onSetActive(c.characterId); }}
                title={isActive ? 'Active character (skills used for EFT import)' : 'Set as active character'}
              >
                <BoltIcon size={14} />
              </button>
              <button
                className="btn-icon btn-icon-del"
                title={`Remove ${c.characterName} and all their saved fits`}
                onClick={() => {
                  if (confirm(`Remove "${c.characterName}" and all their saved fits?`)) onLogout(c.characterId);
                }}
              >
                <TrashIcon />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
