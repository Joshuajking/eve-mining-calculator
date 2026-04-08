import { useState, useEffect } from 'react';
import type { ShipProfile, FleetProfile, AsteroidRow } from './types';
import type { StoredAuth, StoredSkills } from './services/esi/types';
import LeftPanel from './components/LeftPanel';
import ScanInput from './components/ScanInput';
import ResultsTable from './components/ResultsTable';
import EsiLogin from './components/EsiLogin';
import EsiCallback from './components/EsiCallback';
import './styles/app.css';

// ── localStorage keys ─────────────────────────────────────────────────────────
const KEY_SHIPS    = 'emc_ship_profiles';
const KEY_FLEETS   = 'emc_fleet_profiles';
const KEY_ACTIVE   = 'emc_active_fleet_id';
const KEY_ESI_AUTH = 'emc_esi_auth';
const KEY_ESI_SKILLS = 'emc_esi_skills';

// ── Migration from v1 flat FleetProfile format ────────────────────────────────
function migrateV1(): { ships: ShipProfile[]; fleets: FleetProfile[] } | null {
  const raw = localStorage.getItem('emc_profiles');
  if (!raw) return null;
  try {
    const old = JSON.parse(raw) as Array<Record<string, unknown>>;
    const ships: ShipProfile[] = [];
    const fleets: FleetProfile[] = [];
    for (const p of old) {
      const shipId = crypto.randomUUID();
      ships.push({
        id: shipId,
        name: String(p.name ?? 'Migrated Ship'),
        shipType: String(p.shipType ?? ''),
        cargoSize: Number(p.cargoSize ?? 10000),
        residueChance: Number(p.residueChance ?? 0),
        critChance: Number(p.critChance ?? 0),
        critBonusYield: Number(p.critBonusYield ?? 0),
        turretsEnabled: true,
        turretsPerShip: Number(p.turretsPerShip ?? 1),
        yieldPerTurret: Number(p.yieldPerTurret ?? 0),
        turretCycle: Number(p.cycleDuration ?? 60),
        dronesEnabled: false,
        droneCount: 5,
        yieldPerDrone: 50,
        droneCycle: 60,
        droneResidueChance: 0,
        droneResidueVolumeMultiplier: 0,
      });
      fleets.push({
        id: String(p.id ?? crypto.randomUUID()),
        name: String(p.name ?? 'Migrated Fleet'),
        entries: [{ shipProfileId: shipId, count: Number(p.numShips ?? 1) }],
        boost: { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
      });
    }
    localStorage.removeItem('emc_profiles');
    localStorage.removeItem('emc_active_profile_id');
    return { ships, fleets };
  } catch {
    return null;
  }
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function initState(): { ships: ShipProfile[]; fleets: FleetProfile[]; activeId: string | null } {
  const migrated = migrateV1();
  if (migrated) {
    localStorage.setItem(KEY_SHIPS, JSON.stringify(migrated.ships));
    localStorage.setItem(KEY_FLEETS, JSON.stringify(migrated.fleets));
    return { ...migrated, activeId: migrated.fleets[0]?.id ?? null };
  }
  return {
    ships:    loadJSON<ShipProfile[]>(KEY_SHIPS, []),
    fleets:   loadJSON<FleetProfile[]>(KEY_FLEETS, []),
    activeId: localStorage.getItem(KEY_ACTIVE),
  };
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const init = initState();
  const [ships,     setShips]     = useState<ShipProfile[]>(init.ships);
  const [fleets,    setFleets]    = useState<FleetProfile[]>(init.fleets);
  const [activeId,  setActiveId]  = useState<string | null>(init.activeId);
  const [asteroids, setAsteroids] = useState<AsteroidRow[]>([]);

  // ESI auth state
  const [esiAuth,   setEsiAuth]   = useState<StoredAuth   | null>(() => loadJSON(KEY_ESI_AUTH, null));
  const [esiSkills, setEsiSkills] = useState<StoredSkills | null>(() => loadJSON(KEY_ESI_SKILLS, null));

  // Persist fleets/ships
  useEffect(() => { localStorage.setItem(KEY_SHIPS,  JSON.stringify(ships));  }, [ships]);
  useEffect(() => { localStorage.setItem(KEY_FLEETS, JSON.stringify(fleets)); }, [fleets]);
  useEffect(() => {
    if (activeId) localStorage.setItem(KEY_ACTIVE, activeId);
    else localStorage.removeItem(KEY_ACTIVE);
  }, [activeId]);

  // Persist ESI auth
  useEffect(() => {
    if (esiAuth) localStorage.setItem(KEY_ESI_AUTH, JSON.stringify(esiAuth));
    else localStorage.removeItem(KEY_ESI_AUTH);
  }, [esiAuth]);

  useEffect(() => {
    if (esiSkills) localStorage.setItem(KEY_ESI_SKILLS, JSON.stringify(esiSkills));
    else localStorage.removeItem(KEY_ESI_SKILLS);
  }, [esiSkills]);

  // Ship CRUD
  function addShip(s: ShipProfile)  { setShips((p) => [...p, s]); }
  function editShip(s: ShipProfile) { setShips((p) => p.map((x) => (x.id === s.id ? s : x))); }
  function deleteShip(id: string) {
    setShips((p) => p.filter((x) => x.id !== id));
    setFleets((p) => p.map((f) => ({ ...f, entries: f.entries.filter((e) => e.shipProfileId !== id) })));
  }

  // Fleet CRUD
  function addFleet(f: FleetProfile)  { setFleets((p) => [...p, f]); setActiveId(f.id); }
  function editFleet(f: FleetProfile) { setFleets((p) => p.map((x) => (x.id === f.id ? f : x))); }
  function deleteFleet(id: string) {
    setFleets((p) => {
      const remaining = p.filter((x) => x.id !== id);
      if (activeId === id) setActiveId(remaining[0]?.id ?? null);
      return remaining;
    });
  }

  // ESI auth handlers
  function handleEsiSuccess(auth: StoredAuth, skills: StoredSkills) {
    setEsiAuth(auth);
    setEsiSkills(skills);
  }

  function handleLogout() {
    setEsiAuth(null);
    setEsiSkills(null);
  }

  const activeFleet = fleets.find((f) => f.id === activeId) ?? null;

  // ── Handle /callback route ──────────────────────────────────────────────────
  if (window.location.pathname === '/callback') {
    return <EsiCallback onSuccess={handleEsiSuccess} />;
  }

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <h1 className="app-title">
            <span className="title-eve">EVE</span> Mining Fleet Calculator
          </h1>
          <span className="header-sub">Theory-craft mining fleets · Asteroid field completion times</span>
        </div>
        <div className="header-right">
          <EsiLogin auth={esiAuth} onLogout={handleLogout} />
        </div>
      </header>

      <main className="app-main">
        <div className="left-col">
          <LeftPanel
            ships={ships}
            fleets={fleets}
            activeFleetId={activeId}
            esiSkills={esiSkills}
            onSelectFleet={setActiveId}
            onAddShip={addShip}
            onEditShip={editShip}
            onDeleteShip={deleteShip}
            onAddFleet={addFleet}
            onEditFleet={editFleet}
            onDeleteFleet={deleteFleet}
          />
          <ScanInput onParsed={setAsteroids} />
        </div>

        <div className="right-col">
          <ResultsTable
            asteroids={asteroids}
            fleet={activeFleet}
            shipProfiles={ships}
          />
        </div>
      </main>
    </div>
  );
}
