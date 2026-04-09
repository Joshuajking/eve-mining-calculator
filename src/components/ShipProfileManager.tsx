import { useState } from 'react';
import type { ShipProfile } from '../types';
import type { StoredSkills } from '../services/esi/types';
import { formatVolume } from '../utils/calculations';
import ShipProfileForm from './ShipProfileForm';
import { PencilIcon, TrashIcon } from './Icons';

interface Props {
  ships: ShipProfile[];
  esiSkills: StoredSkills | null;
  onAdd: (s: ShipProfile) => void;
  onEdit: (s: ShipProfile) => void;
  onDelete: (id: string) => void;
}

type Mode = 'list' | 'add' | 'edit';

export default function ShipProfileManager({ ships, esiSkills, onAdd, onEdit, onDelete }: Props) {
  const [mode, setMode] = useState<Mode>('list');
  const [editTarget, setEditTarget] = useState<ShipProfile | null>(null);

  function handleSave(s: ShipProfile) {
    if (mode === 'add') onAdd(s);
    else onEdit(s);
    setMode('list');
    setEditTarget(null);
  }

  if (mode === 'add') {
    return (
      <div>
        <div className="panel-header">
          <h3 className="sub-heading">New Ship Profile</h3>
        </div>
        <ShipProfileForm esiSkills={esiSkills} onSave={handleSave} onCancel={() => setMode('list')} />
      </div>
    );
  }

  if (mode === 'edit' && editTarget) {
    return (
      <div>
        <div className="panel-header">
          <h3 className="sub-heading">Edit Ship Profile</h3>
        </div>
        <ShipProfileForm esiSkills={esiSkills} initial={editTarget} onSave={handleSave} onCancel={() => setMode('list')} />
      </div>
    );
  }

  function shipSummary(s: ShipProfile): string {
    const parts: string[] = [];
    if (s.turretsEnabled && s.turretsPerShip > 0) {
      const mod = s.turretModuleName ?? 'turret';
      parts.push(`${s.turretsPerShip}× ${mod} (${s.yieldPerTurret.toFixed(0)} m³)`);
    }
    if (s.dronesEnabled && s.droneCount > 0) {
      const mod = s.droneModuleName ?? 'drone';
      parts.push(`${s.droneCount}× ${mod} (${s.yieldPerDrone.toFixed(0)} m³)`);
    }
    return parts.join(' · ') || 'No yield configured';
  }

  if (ships.length === 0) {
    return (
      <div className="char-no-login">
        <p>No ship profiles yet.</p>
        <button className="btn btn-eve" onClick={() => setMode('add')}>+ Add Ship</button>
      </div>
    );
  }

  return (
    <div>
      <div className="panel-header">
        <span className="section-count">{ships.length} ship{ships.length !== 1 ? 's' : ''}</span>
        <button className="btn btn-eve btn-sm" onClick={() => setMode('add')}>+ Add Ship</button>
      </div>

      <ul className="profile-list">
        {ships.map((s) => (
          <li key={s.id} className="profile-item">
            <div className="profile-info">
              <span className="profile-name">{s.name}</span>
              <span className="profile-sub">
                {s.shipType && <>{s.shipType} &nbsp;·&nbsp;</>}
                {shipSummary(s)} &nbsp;·&nbsp; {formatVolume(s.cargoSize)} cargo
              </span>
            </div>
            <div className="profile-actions">
              <button className="btn-icon btn-icon-edit" title="Edit ship profile"
                onClick={() => { setEditTarget(s); setMode('edit'); }}>
                <PencilIcon />
              </button>
              <button className="btn-icon btn-icon-del" title="Delete ship profile"
                onClick={() => { if (confirm(`Delete ship profile "${s.name}"?`)) onDelete(s.id); }}>
                <TrashIcon />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
