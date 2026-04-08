import { useState } from 'react';
import type { ShipProfile, FleetProfile, CharacterFit } from '../types';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import ShipProfileManager from './ShipProfileManager';
import FleetManager from './FleetManager';
import CharacterManager from './CharacterManager';

interface Props {
  ships:              ShipProfile[];
  fleets:             FleetProfile[];
  activeFleetId:      string | null;
  esiSkills:          StoredSkills | null;
  characters:         StoredAuth[];
  skillsMap:          Record<number, StoredSkills>;
  activeCharId:       number | null;
  charAssignments:    Record<number, string>;
  onSelectFleet:      (id: string) => void;
  onAddShip:          (s: ShipProfile) => void;
  onEditShip:         (s: ShipProfile) => void;
  onDeleteShip:       (id: string) => void;
  onAddFleet:         (f: FleetProfile) => void;
  onEditFleet:        (f: FleetProfile) => void;
  onDeleteFleet:      (id: string) => void;
  onSetActiveChar:    (id: number) => void;
  onLogoutChar:       (id: number) => void;
  onAssignShip:       (charId: number, shipId: string) => void;
  charFits:           Record<number, CharacterFit[]>;
  charSelectedFit:    Record<number, string>;
  onAddCharFit:       (charId: number, fit: CharacterFit, ship: ShipProfile) => void;
  onRemoveCharFit:    (charId: number, fitId: string) => void;
  onSelectCharFit:    (charId: number, fitId: string) => void;
  onAddFleetFromChar: (f: FleetProfile) => void;
}

type Tab = 'ships' | 'fleets' | 'characters';

export default function LeftPanel(props: Props) {
  const [tab, setTab] = useState<Tab>('ships');

  return (
    <section className="panel left-panel">
      <div className="tab-bar">
        <button
          className={`tab-btn ${tab === 'ships' ? 'active' : ''}`}
          onClick={() => setTab('ships')}
        >
          Ships
          <span className="tab-count">{props.ships.length}</span>
        </button>
        <button
          className={`tab-btn ${tab === 'fleets' ? 'active' : ''}`}
          onClick={() => setTab('fleets')}
        >
          Fleets
          <span className="tab-count">{props.fleets.length}</span>
        </button>
        <button
          className={`tab-btn ${tab === 'characters' ? 'active' : ''}`}
          onClick={() => setTab('characters')}
        >
          Characters
          <span className="tab-count">{props.characters.length}</span>
        </button>
      </div>

      <div className="tab-content">
        {tab === 'ships' && (
          <ShipProfileManager
            ships={props.ships}
            esiSkills={props.esiSkills}
            onAdd={props.onAddShip}
            onEdit={props.onEditShip}
            onDelete={props.onDeleteShip}
          />
        )}

        {tab === 'fleets' && (
          <FleetManager
            fleets={props.fleets}
            shipProfiles={props.ships}
            activeId={props.activeFleetId}
            onSelect={props.onSelectFleet}
            onAdd={props.onAddFleet}
            onEdit={props.onEditFleet}
            onDelete={props.onDeleteFleet}
          />
        )}

        {tab === 'characters' && (
          <CharacterManager
            characters={props.characters}
            skillsMap={props.skillsMap}
            activeCharId={props.activeCharId}
            ships={props.ships}
            assignments={props.charAssignments}
            charFits={props.charFits}
            charSelectedFit={props.charSelectedFit}
            onSetActive={props.onSetActiveChar}
            onLogout={props.onLogoutChar}
            onAssign={props.onAssignShip}
            onAddCharFit={props.onAddCharFit}
            onRemoveCharFit={props.onRemoveCharFit}
            onSelectCharFit={props.onSelectCharFit}
            onAddFleet={props.onAddFleetFromChar}
          />
        )}
      </div>
    </section>
  );
}
