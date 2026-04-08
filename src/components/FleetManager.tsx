import { useState } from 'react';
import type { FleetProfile, ShipProfile } from '../types';
import { computeFleetStats, formatVolume } from '../utils/calculations';
import FleetEditor from './FleetEditor';

interface Props {
  fleets: FleetProfile[];
  shipProfiles: ShipProfile[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onAdd: (f: FleetProfile) => void;
  onEdit: (f: FleetProfile) => void;
  onDelete: (id: string) => void;
}

type Mode = 'list' | 'add' | 'edit';

export default function FleetManager({ fleets, shipProfiles, activeId, onSelect, onAdd, onEdit, onDelete }: Props) {
  const [mode, setMode] = useState<Mode>('list');
  const [editTarget, setEditTarget] = useState<FleetProfile | null>(null);

  function handleSave(f: FleetProfile) {
    if (mode === 'add') onAdd(f);
    else onEdit(f);
    setMode('list');
    setEditTarget(null);
  }

  if (mode === 'add') {
    return (
      <div>
        <div className="panel-header">
          <h3 className="sub-heading">New Fleet</h3>
        </div>
        <FleetEditor shipProfiles={shipProfiles} onSave={handleSave} onCancel={() => setMode('list')} />
      </div>
    );
  }

  if (mode === 'edit' && editTarget) {
    return (
      <div>
        <div className="panel-header">
          <h3 className="sub-heading">Edit Fleet</h3>
        </div>
        <FleetEditor initial={editTarget} shipProfiles={shipProfiles} onSave={handleSave} onCancel={() => setMode('list')} />
      </div>
    );
  }

  return (
    <div>
      <div className="panel-header">
        <span className="section-count">{fleets.length} fleet{fleets.length !== 1 ? 's' : ''}</span>
        <button className="btn btn-primary btn-sm" onClick={() => setMode('add')}>+ Add Fleet</button>
      </div>

      {fleets.length === 0 && (
        <p className="empty-hint">No fleets yet. Add one to calculate field times.</p>
      )}

      <ul className="profile-list">
        {fleets.map((f) => {
          const isActive = f.id === activeId;
          const stats = computeFleetStats(f, shipProfiles);
          const shipCount = f.entries.reduce((s, e) => s + e.count, 0);
          const typeCount = f.entries.length;

          return (
            <li key={f.id} className={`profile-item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(f.id)}>
              <div className="profile-info">
                <span className="profile-name">
                  {f.name}
                  {f.boost.active && <span className="boost-badge">⚡</span>}
                </span>
                <span className="profile-sub">
                  {shipCount} ship{shipCount !== 1 ? 's' : ''}, {typeCount} type{typeCount !== 1 ? 's' : ''}
                  &nbsp;·&nbsp;{formatVolume(Math.round(stats.fleetYieldPerSec * 60))}/min
                </span>
              </div>
              <div className="profile-actions" onClick={(e) => e.stopPropagation()}>
                <button className="btn btn-sm btn-ghost"
                  onClick={() => { setEditTarget(f); setMode('edit'); }}>Edit</button>
                <button className="btn btn-sm btn-danger"
                  onClick={() => { if (confirm(`Delete fleet "${f.name}"?`)) onDelete(f.id); }}>Del</button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
