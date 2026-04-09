import { useState } from 'react';
import type { FleetProfile, ShipProfile, CharacterFit } from '../types';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import { computeFleetStats, formatVolume } from '../utils/calculations';
import FleetEditor from './FleetEditor';
import { PencilIcon, TrashIcon } from './Icons';

interface Props {
  fleets:          FleetProfile[];
  shipProfiles:    ShipProfile[];
  activeId:        string | null;
  onSelect:        (id: string) => void;
  onAdd:           (f: FleetProfile) => void;
  onEdit:          (f: FleetProfile) => void;
  onDelete:        (id: string) => void;
  // character context (forwarded to FleetEditor)
  characters?:      StoredAuth[];
  skillsMap?:       Record<number, StoredSkills>;
  charFits?:        Record<number, CharacterFit[]>;
  charSelectedFit?: Record<number, string>;
}

type Mode = 'list' | 'add' | 'edit';

export default function FleetManager({
  fleets, shipProfiles, activeId, onSelect, onAdd, onEdit, onDelete,
  characters = [], skillsMap = {}, charFits = {}, charSelectedFit = {},
}: Props) {
  const [mode,       setMode]       = useState<Mode>('list');
  const [editTarget, setEditTarget] = useState<FleetProfile | null>(null);

  function handleSave(f: FleetProfile) {
    if (mode === 'add') onAdd(f);
    else onEdit(f);
    setMode('list');
    setEditTarget(null);
  }

  const charProps = { characters, skillsMap, charFits, charSelectedFit };

  if (mode === 'add') {
    return (
      <div>
        <div className="panel-header">
          <h3 className="sub-heading">New Fleet</h3>
        </div>
        <FleetEditor
          shipProfiles={shipProfiles}
          onSave={handleSave}
          onCancel={() => setMode('list')}
          {...charProps}
        />
      </div>
    );
  }

  if (mode === 'edit' && editTarget) {
    return (
      <div>
        <div className="panel-header">
          <h3 className="sub-heading">Edit Fleet</h3>
        </div>
        <FleetEditor
          initial={editTarget}
          shipProfiles={shipProfiles}
          onSave={handleSave}
          onCancel={() => setMode('list')}
          {...charProps}
        />
      </div>
    );
  }

  if (fleets.length === 0) {
    return (
      <div className="char-no-login">
        <p>No fleets yet.</p>
        <button className="btn btn-eve" onClick={() => setMode('add')}>+ Add Fleet</button>
      </div>
    );
  }

  return (
    <div>
      <div className="panel-header">
        <span className="section-count">{fleets.length} fleet{fleets.length !== 1 ? 's' : ''}</span>
        <button className="btn btn-eve btn-sm" onClick={() => setMode('add')}>+ Add Fleet</button>
      </div>

      <ul className="profile-list">
        {fleets.map((f) => {
          const isActive  = f.id === activeId;
          const stats     = computeFleetStats(f, shipProfiles);
          const shipCount = f.entries.reduce((s, e) => s + e.count, 0);
          const typeCount = f.entries.length;

          // Characters linked to this fleet — via explicit charId on entry (new fleets)
          // OR inferred by matching a character's selected fit shipProfileId (legacy fleets)
          const fleetShipIds = new Set(f.entries.map((e) => e.shipProfileId));
          const linkedChars = characters
            .filter((c) => {
              // explicit link
              if (f.entries.some((e) => e.charId === c.characterId)) return true;
              // inferred: character's selected fit points to a ship profile in this fleet
              const selFitId = charSelectedFit[c.characterId];
              const fit = (charFits[c.characterId] ?? []).find((cf) => cf.id === selFitId);
              return fit ? fleetShipIds.has(fit.shipProfileId) : false;
            });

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
                {linkedChars.length > 0 && (
                  <span className="fleet-char-chips">
                    {linkedChars.map((c) => (
                      <span key={c.characterId} className="fleet-char-chip" title={c.characterName}>
                        <img
                          src={c.portraitUrl}
                          alt={c.characterName}
                          className="fleet-char-chip-portrait"
                          onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                        />
                        <span className="fleet-char-chip-name">{c.characterName.split(' ')[0]}</span>
                      </span>
                    ))}
                  </span>
                )}
              </div>
              <div className="profile-actions" onClick={(e) => e.stopPropagation()}>
                <button className="btn-icon btn-icon-edit" title="Edit fleet"
                  onClick={() => { setEditTarget(f); setMode('edit'); }}>
                  <PencilIcon />
                </button>
                <button className="btn-icon btn-icon-del" title="Delete fleet"
                  onClick={() => { if (confirm(`Delete fleet "${f.name}"?`)) onDelete(f.id); }}>
                  <TrashIcon />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
