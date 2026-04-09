import React, { useState } from 'react';
import type { ShipProfile } from '../types';
import type { StoredSkills } from '../services/esi/types';
import FitImporter from './FitImporter';

interface Props {
  initial?: ShipProfile;
  esiSkills?: StoredSkills | null;
  onSave: (profile: ShipProfile) => void;
  onCancel: () => void;
}

const DEFAULT: Omit<ShipProfile, 'id'> = {
  name: '',
  shipType: '',
  cargoSize: 10000,
  residueChance: 27.2,
  critChance: 100,
  critBonusYield: 288,
  turretsEnabled: true,
  turretsPerShip: 3,
  yieldPerTurret: 500,
  turretCycle: 180,
  dronesEnabled: false,
  droneCount: 5,
  yieldPerDrone: 50,
  droneCycle: 60,
  droneResidueChance: 0,
  droneResidueVolumeMultiplier: 0,
};

export default function ShipProfileForm({ initial, esiSkills, onSave, onCancel }: Props) {
  const [form, setForm] = useState<Omit<ShipProfile, 'id'>>(
    initial ? { ...initial } : { ...DEFAULT }
  );
  const [showImporter, setShowImporter] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, id: initial?.id ?? crypto.randomUUID() });
  }

  function numField(
    label: string,
    key: keyof Omit<ShipProfile, 'id' | 'name' | 'shipType' | 'turretsEnabled' | 'dronesEnabled'>,
    unit?: string,
    step = 1
  ) {
    return (
      <div className="form-field">
        <label>{label}{unit && <span className="unit"> {unit}</span>}</label>
        <div className="num-input-row">
          <button type="button" className="step-btn"
            onClick={() => set(key, Math.max(0, parseFloat(((form[key] as number) - step).toFixed(10))))}>−</button>
          <input type="number" value={form[key] as number} step="any" min={0}
            onChange={(e) => set(key, parseFloat(e.target.value) || 0)} />
          <button type="button" className="step-btn"
            onClick={() => set(key, parseFloat(((form[key] as number) + step).toFixed(10)))}>+</button>
        </div>
      </div>
    );
  }

  return (
    <>
    {showImporter && (
      <FitImporter
        skills={esiSkills}
        currentForm={form}
        onApply={(updated) => setForm(updated)}
        onClose={() => setShowImporter(false)}
      />
    )}
    <form className="profile-form" onSubmit={handleSubmit}>

      {/* EFT import button — always available */}
      <button
        type="button"
        className="btn btn-eve btn-sm fit-import-btn"
        onClick={() => setShowImporter(true)}
      >
        ⬇ Import from EFT Fit
      </button>

      {/* Identity */}
      <div className="form-field">
        <label>Profile name</label>
        <input type="text" placeholder="e.g. My Hulk" value={form.name}
          onChange={(e) => set('name', e.target.value)} required />
      </div>
      <div className="form-field">
        <label>Ship type</label>
        <input type="text" placeholder="e.g. Hulk, Orca, Venture" value={form.shipType}
          onChange={(e) => set('shipType', e.target.value)} />
      </div>
      {numField('Cargo size', 'cargoSize', 'm³', 1000)}

      {/* Shared stats */}
      <div className="form-section-label">Mining Stats</div>
      <div className="form-row">
        {numField('Residue chance', 'residueChance', '%', 0.1)}
        {numField('Crit chance', 'critChance', '%', 1)}
      </div>
      {numField('Crit bonus yield', 'critBonusYield', '%', 1)}

      {/* Turrets section */}
      <div className="form-section-header">
        <label className="toggle-label">
          <input type="checkbox" checked={form.turretsEnabled}
            onChange={(e) => set('turretsEnabled', e.target.checked)} />
          <span>Turrets / Strip Miners</span>
        </label>
      </div>
      {form.turretsEnabled && (
        <div className="form-subsection">
          {form.turretModuleName && (
            <p className="module-name-label">Module: <strong>{form.turretModuleName}</strong></p>
          )}
          <div className="form-row">
            {numField('Turrets', 'turretsPerShip')}
            {numField('Yield / turret', 'yieldPerTurret', 'm³')}
          </div>
          {numField('Cycle duration', 'turretCycle', 'sec')}
        </div>
      )}

      {/* Drones section */}
      <div className="form-section-header">
        <label className="toggle-label">
          <input type="checkbox" checked={form.dronesEnabled}
            onChange={(e) => set('dronesEnabled', e.target.checked)} />
          <span>Mining Drones</span>
        </label>
      </div>
      {form.dronesEnabled && (
        <div className="form-subsection">
          {form.droneModuleName && (
            <p className="module-name-label">Module: <strong>{form.droneModuleName}</strong></p>
          )}
          <div className="form-row">
            {numField('Drone count', 'droneCount')}
            {numField('Yield / drone', 'yieldPerDrone', 'm³')}
          </div>
          {numField('Drone cycle', 'droneCycle', 'sec')}
          <div className="form-section-label" style={{ marginTop: 4 }}>Drone Residue</div>
          <div className="form-row">
            {numField('Residue probability', 'droneResidueChance', '%', 0.1)}
            {numField('Volume multiplier', 'droneResidueVolumeMultiplier', 'x', 0.01)}
          </div>
          <p className="field-hint">
            When residue fires, asteroid loses an extra&nbsp;
            <strong>{(form.droneResidueChance / 100 * form.droneResidueVolumeMultiplier * 100).toFixed(1)}%</strong>
            &nbsp;of drone yield as waste.
          </p>
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">Save Ship</button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
    </>
  );
}
