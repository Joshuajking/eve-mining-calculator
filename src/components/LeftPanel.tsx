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
  charImplants:     Record<number, number[]>;
  charBoosters:     Record<number, number>;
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
  onAddFleetFromChar:  (f: FleetProfile) => void;
  onSetCharImplants:   (charId: number, implants: number[]) => void;
  onSetBooster:        (charId: number, pct: number) => void;
  onRefreshSkills:     (char: import('../services/esi/types').StoredAuth) => Promise<void>;
  // session fleet (built from character selections in Overview)
  onSetSessionFleet:  (f: FleetProfile | null) => void;
  // scan (passed to Overview tab)
  onParsed:           (rows: AsteroidRow[]) => void;
  // market prices (passed to Overview tab for ore snapshot)
  marketPrices:       Record<number, number>;
  pricesLoading:      boolean;
}

type Tab = 'overview' | 'ships' | 'fleets' | 'characters';

const VALID_TABS: Tab[] = ['overview', 'characters', 'ships', 'fleets'];

export default function LeftPanel(props: Props) {
  const [tab, setTab] = useState<Tab>(() => {
    const saved = localStorage.getItem('emc_active_tab');
    return (VALID_TABS.includes(saved as Tab) ? saved : 'overview') as Tab;
  });

  function handleSetTab(t: Tab) {
    setTab(t);
    localStorage.setItem('emc_active_tab', t);
  }

  return (
    <section className="panel left-panel">
      <div className="tab-bar">
        <button className={`tab-btn ${tab === 'overview'    ? 'active' : ''}`} onClick={() => handleSetTab('overview')}>
          Overview
        </button>
        <button className={`tab-btn ${tab === 'characters'  ? 'active' : ''}`} onClick={() => handleSetTab('characters')}>
          Characters
          <span className="tab-count">{props.characters.length}</span>
        </button>
        <button className={`tab-btn ${tab === 'ships'       ? 'active' : ''}`} onClick={() => handleSetTab('ships')}>
          Ships
          <span className="tab-count">{props.ships.length}</span>
        </button>
        <button className={`tab-btn ${tab === 'fleets'      ? 'active' : ''}`} onClick={() => handleSetTab('fleets')}>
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
            charAssignments={props.charAssignments}
            onSetSessionFleet={props.onSetSessionFleet}
            onParsed={props.onParsed}
            marketPrices={props.marketPrices}
            pricesLoading={props.pricesLoading}
            skillsMap={props.skillsMap}
            charImplants={props.charImplants}
            charBoosters={props.charBoosters}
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
            charImplants={props.charImplants}
            charBoosters={props.charBoosters}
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
            onSetCharImplants={props.onSetCharImplants}
            onSetBooster={props.onSetBooster}
            onRefreshSkills={props.onRefreshSkills}
          />
        )}
      </div>
    </section>
  );
}
