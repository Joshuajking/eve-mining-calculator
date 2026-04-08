import { useState } from 'react';
import type { ShipProfile, FleetProfile } from '../types';
import type { StoredSkills } from '../services/esi/types';
import ShipProfileManager from './ShipProfileManager';
import FleetManager from './FleetManager';

interface Props {
  ships: ShipProfile[];
  fleets: FleetProfile[];
  activeFleetId: string | null;
  esiSkills: StoredSkills | null;
  onSelectFleet: (id: string) => void;
  onAddShip: (s: ShipProfile) => void;
  onEditShip: (s: ShipProfile) => void;
  onDeleteShip: (id: string) => void;
  onAddFleet: (f: FleetProfile) => void;
  onEditFleet: (f: FleetProfile) => void;
  onDeleteFleet: (id: string) => void;
}

type Tab = 'ships' | 'fleets';

export default function LeftPanel(props: Props) {
  const [tab, setTab] = useState<Tab>('ships');

  return (
    <section className="panel left-panel">
      <div className="tab-bar">
        <button
          className={`tab-btn ${tab === 'ships' ? 'active' : ''}`}
          onClick={() => setTab('ships')}
        >
          Ship Profiles
          <span className="tab-count">{props.ships.length}</span>
        </button>
        <button
          className={`tab-btn ${tab === 'fleets' ? 'active' : ''}`}
          onClick={() => setTab('fleets')}
        >
          Fleets
          <span className="tab-count">{props.fleets.length}</span>
        </button>
      </div>

      <div className="tab-content">
        {tab === 'ships' ? (
          <ShipProfileManager
            ships={props.ships}
            esiSkills={props.esiSkills}
            onAdd={props.onAddShip}
            onEdit={props.onEditShip}
            onDelete={props.onDeleteShip}
          />
        ) : (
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
      </div>
    </section>
  );
}
