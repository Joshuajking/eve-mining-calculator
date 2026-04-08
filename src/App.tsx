import { useState, useEffect } from 'react';
import type { FleetProfile, AsteroidRow } from './types';
import ProfileManager from './components/ProfileManager';
import ScanInput from './components/ScanInput';
import ResultsTable from './components/ResultsTable';
import './styles/app.css';

const STORAGE_PROFILES = 'emc_profiles';
const STORAGE_ACTIVE = 'emc_active_profile_id';

function loadProfiles(): FleetProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_PROFILES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function loadActiveId(): string | null {
  return localStorage.getItem(STORAGE_ACTIVE);
}

export default function App() {
  const [profiles, setProfiles] = useState<FleetProfile[]>(loadProfiles);
  const [activeId, setActiveId] = useState<string | null>(loadActiveId);
  const [asteroids, setAsteroids] = useState<AsteroidRow[]>([]);

  useEffect(() => {
    localStorage.setItem(STORAGE_PROFILES, JSON.stringify(profiles));
  }, [profiles]);

  useEffect(() => {
    if (activeId) localStorage.setItem(STORAGE_ACTIVE, activeId);
    else localStorage.removeItem(STORAGE_ACTIVE);
  }, [activeId]);

  function addProfile(p: FleetProfile) {
    setProfiles((prev) => [...prev, p]);
    setActiveId(p.id);
  }

  function editProfile(p: FleetProfile) {
    setProfiles((prev) => prev.map((x) => (x.id === p.id ? p : x)));
  }

  function deleteProfile(id: string) {
    setProfiles((prev) => {
      const remaining = prev.filter((x) => x.id !== id);
      if (activeId === id) {
        setActiveId(remaining.length > 0 ? remaining[0].id : null);
      }
      return remaining;
    });
  }

  const activeProfile = profiles.find((p) => p.id === activeId) ?? null;

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-inner">
          <h1 className="app-title">
            <span className="title-eve">EVE</span> Mining Fleet Calculator
          </h1>
          <span className="header-sub">Asteroid field completion times for your fleet</span>
        </div>
      </header>

      <main className="app-main">
        <div className="left-col">
          <ProfileManager
            profiles={profiles}
            activeId={activeId}
            onSelect={setActiveId}
            onAdd={addProfile}
            onEdit={editProfile}
            onDelete={deleteProfile}
          />
          <ScanInput onParsed={setAsteroids} />
        </div>

        <div className="right-col">
          <ResultsTable asteroids={asteroids} profile={activeProfile} />
        </div>
      </main>
    </div>
  );
}
