import { useState } from 'react';
import type { FleetProfile } from '../types';
import { computeFleetStats, formatVolume } from '../utils/calculations';
import ProfileForm from './ProfileForm';

interface Props {
  profiles: FleetProfile[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: (p: FleetProfile) => void;
  onEdit: (p: FleetProfile) => void;
  onDelete: (id: string) => void;
}

type Mode = 'list' | 'add' | 'edit';

export default function ProfileManager({
  profiles,
  activeId,
  onSelect,
  onAdd,
  onEdit,
  onDelete,
}: Props) {
  const [mode, setMode] = useState<Mode>('list');
  const [editTarget, setEditTarget] = useState<FleetProfile | null>(null);

  function startEdit(p: FleetProfile) {
    setEditTarget(p);
    setMode('edit');
  }

  function handleSave(p: FleetProfile) {
    if (mode === 'add') onAdd(p);
    else onEdit(p);
    setMode('list');
    setEditTarget(null);
  }

  if (mode === 'add') {
    return (
      <section className="panel profile-panel">
        <h2>New Fleet Profile</h2>
        <ProfileForm onSave={handleSave} onCancel={() => setMode('list')} />
      </section>
    );
  }

  if (mode === 'edit' && editTarget) {
    return (
      <section className="panel profile-panel">
        <h2>Edit Profile</h2>
        <ProfileForm
          initial={editTarget}
          onSave={handleSave}
          onCancel={() => setMode('list')}
        />
      </section>
    );
  }

  return (
    <section className="panel profile-panel">
      <div className="panel-header">
        <h2>Fleet Profiles</h2>
        <button className="btn btn-primary btn-sm" onClick={() => setMode('add')}>
          + Add Profile
        </button>
      </div>

      {profiles.length === 0 && (
        <p className="empty-hint">No profiles yet. Add one to get started.</p>
      )}

      <ul className="profile-list">
        {profiles.map((p) => {
          const stats = computeFleetStats(p);
          const isActive = p.id === activeId;
          return (
            <li
              key={p.id}
              className={`profile-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(p.id)}
            >
              <div className="profile-info">
                <span className="profile-name">{p.name}</span>
                <span className="profile-sub">
                  {p.numShips}× {p.shipType || 'Ship'} &nbsp;·&nbsp;
                  {formatVolume(Math.round(stats.fleetYieldPerSec * 60))}/min
                </span>
              </div>
              <div className="profile-actions" onClick={(e) => e.stopPropagation()}>
                <button className="btn btn-sm btn-ghost" onClick={() => startEdit(p)}>Edit</button>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    if (confirm(`Delete profile "${p.name}"?`)) onDelete(p.id);
                  }}
                >Del</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
