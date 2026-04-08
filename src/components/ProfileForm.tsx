import React, { useState } from 'react';
import type { FleetProfile } from '../types';

interface Props {
  initial?: FleetProfile;
  onSave: (profile: FleetProfile) => void;
  onCancel: () => void;
}

const DEFAULT: Omit<FleetProfile, 'id'> = {
  name: '',
  shipType: '',
  numShips: 1,
  yieldPerTurret: 56,
  cycleDuration: 15,
  turretsPerShip: 15,
  cargoSize: 10000,
  residueChance: 27.2,
  critChance: 100,
  critBonusYield: 288,
};

export default function ProfileForm({ initial, onSave, onCancel }: Props) {
  const [form, setForm] = useState<Omit<FleetProfile, 'id'>>(
    initial ? { ...initial } : { ...DEFAULT }
  );

  function set<K extends keyof typeof form>(key: K, value: typeof form[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave({
      ...form,
      id: initial?.id ?? crypto.randomUUID(),
    });
  }

  function numField(
    label: string,
    key: keyof Omit<FleetProfile, 'id' | 'name' | 'shipType'>,
    unit?: string,
    step = 1
  ) {
    return (
      <div className="form-field">
        <label>{label}{unit ? <span className="unit"> {unit}</span> : null}</label>
        <div className="num-input-row">
          <button
            type="button"
            className="step-btn"
            onClick={() => set(key, Math.max(0, parseFloat(((form[key] as number) - step).toFixed(10))))}
          >−</button>
          <input
            type="number"
            value={form[key] as number}
            step="any"
            min={0}
            onChange={(e) => set(key, parseFloat(e.target.value) || 0)}
          />
          <button
            type="button"
            className="step-btn"
            onClick={() => set(key, parseFloat(((form[key] as number) + step).toFixed(10)))}
          >+</button>
        </div>
      </div>
    );
  }

  return (
    <form className="profile-form" onSubmit={handleSubmit}>
      <div className="form-field">
        <label>Profile name</label>
        <input
          type="text"
          placeholder="e.g. 3x Hulk"
          value={form.name}
          onChange={(e) => set('name', e.target.value)}
          required
        />
      </div>
      <div className="form-field">
        <label>Ship type</label>
        <input
          type="text"
          placeholder="e.g. Hulk"
          value={form.shipType}
          onChange={(e) => set('shipType', e.target.value)}
        />
      </div>

      <div className="form-row">
        {numField('Number of ships', 'numShips')}
        {numField('Turrets / ship', 'turretsPerShip')}
      </div>
      <div className="form-row">
        {numField('Yield / turret', 'yieldPerTurret', 'm³')}
        {numField('Cycle duration', 'cycleDuration', 'sec')}
      </div>
      {numField('Cargo size', 'cargoSize', 'm³', 1000)}
      <div className="form-row">
        {numField('Residue chance', 'residueChance', '%', 0.1)}
        {numField('Critical chance', 'critChance', '%', 1)}
      </div>
      {numField('Critical bonus yield', 'critBonusYield', '%', 1)}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary">Save</button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
