import React, { useState } from 'react';
import type { FleetProfile, FleetEntry, FleetBoost, ShipProfile } from '../types';

interface Props {
  initial?: FleetProfile;
  shipProfiles: ShipProfile[];
  onSave: (fleet: FleetProfile) => void;
  onCancel: () => void;
}

const DEFAULT_BOOST: FleetBoost = {
  active: false,
  cycleTimeReduction: 0,
  yieldBonus: 0,
  extraTurrets: 0,
  residueReduction: 0,
};

export default function FleetEditor({ initial, shipProfiles, onSave, onCancel }: Props) {
  const [name, setName] = useState(initial?.name ?? '');
  const [entries, setEntries] = useState<FleetEntry[]>(initial?.entries ?? []);
  const [boost, setBoost] = useState<FleetBoost>(initial?.boost ?? { ...DEFAULT_BOOST });

  function setBoostField<K extends keyof FleetBoost>(key: K, value: FleetBoost[K]) {
    setBoost((prev) => ({ ...prev, [key]: value }));
  }

  function addEntry() {
    const first = shipProfiles[0];
    if (!first) return;
    setEntries((prev) => [...prev, { shipProfileId: first.id, count: 1 }]);
  }

  function updateEntry(index: number, patch: Partial<FleetEntry>) {
    setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, ...patch } : e)));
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

  return (
    <form className="profile-form" onSubmit={handleSubmit}>
      <div className="form-field">
        <label>Fleet name</label>
        <input type="text" placeholder="e.g. Main Mining Fleet" value={name}
          onChange={(e) => setName(e.target.value)} required />
      </div>

      {/* Ship entries */}
      <div className="form-section-label">Ships in Fleet</div>

      {entries.length === 0 && (
        <p className="empty-hint" style={{ marginBottom: 6 }}>Add at least one ship type.</p>
      )}

      {entries.map((entry, i) => (
        <div key={i} className="fleet-entry-row">
          {/* Ship profile selector */}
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

          {/* Count — only show full +/− when count > 1, otherwise just a + to expand */}
          <div className="entry-count-row">
            <button type="button" className="step-btn"
              onClick={() => updateEntry(i, { count: Math.max(1, entry.count - 1) })}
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
              onClick={() => updateEntry(i, { count: entry.count + 1 })}>+</button>
          </div>

          <button type="button" className="btn btn-sm btn-danger entry-remove"
            onClick={() => removeEntry(i)}>✕</button>
        </div>
      ))}

      <button type="button" className="btn btn-secondary btn-sm"
        onClick={addEntry} disabled={noShips}
        title={noShips ? 'Create ship profiles first' : undefined}>
        + Add Ship Type
      </button>

      {/* Command burst section */}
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
