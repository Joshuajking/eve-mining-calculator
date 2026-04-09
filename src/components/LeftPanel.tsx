import { useState } from 'react';
import type { ShipProfile, FleetProfile, CharacterFit, AsteroidRow } from '../types';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import ShipProfileManager from './ShipProfileManager';
import FleetManager from './FleetManager';
import CharacterManager from './CharacterManager';
import OverviewTab from './OverviewTab';

interface Props {
  // data
  ships:              ShipProfile[];
  fleets:             FleetProfile[];
  activeFleetId:      string | null;
  esiSkills:          StoredSkills | null;
  characters:         StoredAuth[];
  skillsMap:          Record<number, StoredSkills>;
  activeCharId:       number | null;
  charAssignments:    Record<number, string>;
  charFits:           Record<number, CharacterFit[]>;
  charSelectedFit:    Record<number, string>;
  // fleet actions
  onSelectFleet:      (id: string) => void;
  onAddFleet:         (f: FleetProfile) => void;
  onEditFleet:        (f: FleetProfile) => void;
  onDeleteFleet:      (id: string) => void;
  // ship actions
  onAddShip:          (s: ShipProfile) => void;
  onEditShip:         (s: ShipProfile) => void;
  onDeleteShip:       (id: string) => void;
  // character actions
  onSetActiveChar:    (id: number) => void;
  onLogoutChar:       (id: number) => void;
  onAssignShip:       (charId: number, shipId: string) => void;
  onAddCharFit:       (charId: number, fit: CharacterFit, ship: ShipProfile) => void;
  onRemoveCharFit:    (charId: number, fitId: string) => void;
  onSelectCharFit:    (charId: number, fitId: string) => void;
  onAddFleetFromChar: (f: FleetProfile) => void;
  // session fleet (built from character selections in Overview)
  onSetSessionFleet:  (f: FleetProfile | null) => void;
  // scan (passed to Overview tab)
  onParsed:           (rows: AsteroidRow[]) => void;
  // market prices (passed to Overview tab for ore snapshot)
  marketPrices:       Record<number, number>;
  pricesLoading:      boolean;
}

type Tab = 'overview' | 'ships' | 'fleets' | 'characters';

export default function LeftPanel(props: Props) {
  const [tab, setTab] = useState<Tab>('overview');

  return (
    <section className="panel left-panel">
      <div className="tab-bar">
        <button className={`tab-btn ${tab === 'overview'    ? 'active' : ''}`} onClick={() => setTab('overview')}>
          Overview
        </button>
        <button className={`tab-btn ${tab === 'characters'  ? 'active' : ''}`} onClick={() => setTab('characters')}>
          Characters
          <span className="tab-count">{props.characters.length}</span>
        </button>
        <button className={`tab-btn ${tab === 'ships'       ? 'active' : ''}`} onClick={() => setTab('ships')}>
          Ships
          <span className="tab-count">{props.ships.length}</span>
        </button>
        <button className={`tab-btn ${tab === 'fleets'      ? 'active' : ''}`} onClick={() => setTab('fleets')}>
          Fleets
          <span className="tab-count">{props.fleets.length}</span>
        </button>
      </div>

      <div className="tab-content">
        {tab === 'overview' && (
          <OverviewTab
            fleets={props.fleets}
            ships={props.ships}
            activeFleetId={props.activeFleetId}
            onSelectFleet={props.onSelectFleet}
            characters={props.characters}
            charFits={props.charFits}
            charSelectedFit={props.charSelectedFit}
            onSetSessionFleet={props.onSetSessionFleet}
            onParsed={props.onParsed}
            marketPrices={props.marketPrices}
            pricesLoading={props.pricesLoading}
          />
        )}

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
            characters={props.characters}
            skillsMap={props.skillsMap}
            charFits={props.charFits}
            charSelectedFit={props.charSelectedFit}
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
