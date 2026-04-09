import React, { useState } from 'react';
import type { FleetProfile, FleetEntry, FleetBoost, ShipProfile } from '../types';
import type { StoredAuth } from '../services/esi/types';
import type { CharacterFit } from '../types';

interface Props {
  initial?: FleetProfile;
  shipProfiles: ShipProfile[];
  onSave: (fleet: FleetProfile) => void;
  onCancel: () => void;
  // optional character context (for "Add from Character" section)
  characters?:      StoredAuth[];
  charFits?:        Record<number, CharacterFit[]>;
  charSelectedFit?: Record<number, string>;
}

const DEFAULT_BOOST: FleetBoost = {
  active: false,
  cycleTimeReduction: 0,
  yieldBonus: 0,
  extraTurrets: 0,
  residueReduction: 0,
};

export default function FleetEditor({
  initial, shipProfiles, onSave, onCancel,
  characters = [], charFits = {}, charSelectedFit = {},
}: Props) {
  const [name,    setName]    = useState(initial?.name ?? '');
  const [entries, setEntries] = useState<FleetEntry[]>(initial?.entries ?? []);
  const [boost,   setBoost]   = useState<FleetBoost>(initial?.boost ?? { ...DEFAULT_BOOST });

  function setBoostField<K extends keyof FleetBoost>(key: K, value: FleetBoost[K]) {
    setBoost((prev) => ({ ...prev, [key]: value }));
  }

  function addEntry() {
    const first = shipProfiles[0];
    if (!first) return;
    setEntries((prev) => [...prev, { shipProfileId: first.id, count: 1 }]);
  }

  function addCharEntry(charId: number) {
    const selFitId = charSelectedFit[charId];
    const fit = (charFits[charId] ?? []).find((f: CharacterFit) => f.id === selFitId);
    if (!fit) return;
    setEntries((prev) => [...prev, { shipProfileId: fit.shipProfileId, count: 1, charId }]);
  }

  function updateEntry(index: number, patch: Partial<FleetEntry>) {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, ...patch } : e)));
  }

  // Always reads latest count from state (avoids stale-closure on rapid clicks)
  function stepCount(index: number, delta: number) {
    setEntries((prev) => prev.map((e, i) =>
      i === index ? { ...e, count: Math.max(1, e.count + delta) } : e
    ));
  }

  function removeEntry(index: number) {
    setEntries((prev) => prev.filter((_, i) => i !== index));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || entries.length === 0) return;
    onSave({
      id: initial?.id ?? crypto.randomUUID(),
      name: name.trim(),
      entries,
      boost,
    });
  }

  function boostNumField(
    label: string,
    key: keyof Omit<FleetBoost, 'active'>,
    unit?: string,
    step = 0.1
  ) {
    const val = boost[key] as number;
    return (
      <div className="form-field">
        <label>{label}{unit && <span className="unit"> {unit}</span>}</label>
        <div className="num-input-row">
          <button type="button" className="step-btn"
            onClick={() => setBoostField(key, Math.max(0, parseFloat((val - step).toFixed(10))))}>−</button>
          <input type="number" value={val} step="any" min={0}
            onChange={(e) => setBoostField(key, parseFloat(e.target.value) || 0)} />
          <button type="button" className="step-btn"
            onClick={() => setBoostField(key, parseFloat((val + step).toFixed(10)))}>+</button>
        </div>
      </div>
    );
  }

  const noShips = shipProfiles.length === 0;

  // Characters that have a selected fit (can be added to fleet)
  const addableChars = characters.filter((c) => {
    const selFitId = charSelectedFit[c.characterId];
    return selFitId && (charFits[c.characterId] ?? []).some((f: CharacterFit) => f.id === selFitId);
  });

  return (
    <form className="profile-form" onSubmit={handleSubmit}>
      <div className="form-field">
        <label>Fleet name</label>
        <input type="text" placeholder="e.g. Main Mining Fleet" value={name}
          onChange={(e) => setName(e.target.value)} required />
      </div>

      {/* ── Ships in Fleet ──────────────────────────────────────────────── */}
      <div className="form-section-label">Ships in Fleet</div>

      {entries.length === 0 && (
        <p className="empty-hint" style={{ marginBottom: 6 }}>Add ship profiles or characters below.</p>
      )}

      {entries.map((entry, i) => {
        const isCharEntry = !!entry.charId;
        const char = isCharEntry ? characters.find((c) => c.characterId === entry.charId) : null;
        const shipProfile = shipProfiles.find((s) => s.id === entry.shipProfileId);

        if (isCharEntry) {
          // Character-linked entry: portrait + name + ship, count locked at 1
          return (
            <div key={i} className="fleet-entry-row fleet-entry-char">
              {char && (
                <img
                  src={char.portraitUrl}
                  alt={char.characterName}
                  className="fleet-char-portrait"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              )}
              <span className="fleet-char-label">
                <span className="fleet-char-name">
                  {char?.characterName.split(' ')[0] ?? '?'}
                </span>
                <span className="fleet-char-ship">
                  {shipProfile?.name ?? 'Unknown ship'}
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm btn-danger entry-remove"
                onClick={() => removeEntry(i)}
              >✕</button>
            </div>
          );
        }

        // Regular ship-profile entry
        return (
          <div key={i} className="fleet-entry-row">
            <select
              className="entry-select"
              value={entry.shipProfileId}
              onChange={(e) => updateEntry(i, { shipProfileId: e.target.value })}
            >
              {shipProfiles.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.shipType ? ` (${s.shipType})` : ''}
                </option>
              ))}
            </select>

            <div className="entry-count-row">
              <button type="button" className="step-btn"
                onClick={() => stepCount(i, -1)}
                disabled={entry.count <= 1}>−</button>
              <input
                type="number"
                className="entry-count"
                value={entry.count}
                min={1}
                step={1}
                onChange={(e) => updateEntry(i, { count: Math.max(1, parseInt(e.target.value) || 1) })}
                title="Number of ships of this type in the fleet"
              />
              <button type="button" className="step-btn"
                onClick={() => stepCount(i, +1)}>+</button>
            </div>

            <button type="button" className="btn btn-sm btn-danger entry-remove"
              onClick={() => removeEntry(i)}>✕</button>
          </div>
        );
      })}

      {/* ── Add ship profile entry ──────────────────────────────────────── */}
      <button type="button" className="btn btn-secondary btn-sm"
        onClick={addEntry} disabled={noShips}
        title={noShips ? 'Create ship profiles first' : undefined}>
        + Add Ship Profile
      </button>

      {/* ── Add from Character section ──────────────────────────────────── */}
      {addableChars.length > 0 && (
        <div className="char-entry-section">
          <div className="char-entry-section-label">Add Character</div>
          <div className="char-pick-grid">
            {addableChars.map((c) => {
              const selFitId  = charSelectedFit[c.characterId];
              const fit       = (charFits[c.characterId] ?? []).find((f: CharacterFit) => f.id === selFitId);
              const shipName  = fit ? (shipProfiles.find((s) => s.id === fit.shipProfileId)?.name ?? fit.name) : '';
              const alreadyIn = entries.some((e) => e.charId === c.characterId);

              return (
                <button
                  key={c.characterId}
                  type="button"
                  className={`char-pick-btn ${alreadyIn ? 'char-pick-added' : ''}`}
                  disabled={alreadyIn}
                  onClick={() => addCharEntry(c.characterId)}
                  title={alreadyIn ? 'Already in fleet' : `Add ${c.characterName} — ${shipName}`}
                >
                  <img
                    src={c.portraitUrl}
                    alt={c.characterName}
                    className="char-pick-portrait"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                  <span className="char-pick-name">{c.characterName.split(' ')[0]}</span>
                  {shipName && <span className="char-pick-ship">{shipName}</span>}
                  {alreadyIn && <span className="char-pick-added-badge">✓</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ── Command burst section ──────────────────────────────────────── */}
      <div className="boost-section">
        <label className="boost-header-toggle toggle-label">
          <span className="toggle-switch-wrap">
            <input type="checkbox" checked={boost.active}
              onChange={(e) => setBoostField('active', e.target.checked)} />
            <span className="toggle-switch" />
          </span>
          <span className="boost-title">⚡ Command Bursts {boost.active ? '(Active)' : '(Inactive)'}</span>
        </label>

        {boost.active && (
          <div className="boost-fields">
            <div className="form-row">
              {boostNumField('Cycle time reduction', 'cycleTimeReduction', '%', 0.1)}
              {boostNumField('Yield bonus', 'yieldBonus', '%', 0.1)}
            </div>
            <div className="form-row">
              {boostNumField('Extra turrets / drones', 'extraTurrets', '', 1)}
              {boostNumField('Residue reduction', 'residueReduction', '%', 0.1)}
            </div>
          </div>
        )}
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary"
          disabled={entries.length === 0}>Save Fleet</button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
