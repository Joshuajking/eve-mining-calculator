import { useState, useEffect, useRef } from 'react';
import type { ShipProfile, FleetProfile, AsteroidRow, CharacterFit } from './types';
import type { StoredAuth, StoredSkills } from './services/esi/types';
import LeftPanel from './components/LeftPanel';
import ResultsTable from './components/ResultsTable';
import EsiLogin from './components/EsiLogin';
import EsiCallback from './components/EsiCallback';
import { getOreTypeId } from './data/oreTypeIds';
import { getCompressedTypeId } from './data/compressedOreIds';
import { fetchJitaPrices, purgeMissingFromCache } from './services/esi/market';
import { fetchSkills, areSkillsStale } from './services/esi/api';
import { isTokenExpired, refreshAccessToken } from './services/esi/auth';
import { parseScan } from './utils/parseScan';
import './styles/app.css';

// ── localStorage keys ─────────────────────────────────────────────────────────
const KEY_SHIPS        = 'emc_ship_profiles';
const KEY_FLEETS       = 'emc_fleet_profiles';
const KEY_ACTIVE       = 'emc_active_fleet_id';
const KEY_CHARACTERS   = 'emc_esi_characters';          // StoredAuth[]
const KEY_SKILLS       = 'emc_esi_skills_map';          // Record<charId, StoredSkills>
const KEY_ACTIVE_CHAR   = 'emc_esi_active_char_id';      // number (as string)
const KEY_CHAR_ASSIGN   = 'emc_char_assignments';        // Record<charId, shipProfileId>
const KEY_CHAR_FITS     = 'emc_char_fits';               // Record<charId, CharacterFit[]>
const KEY_CHAR_SEL_FIT  = 'emc_char_selected_fit';       // Record<charId, fitId>
const KEY_CHAR_IMPLANTS = 'emc_char_implants';   // Record<charId, number[]> — selected implant type IDs
const KEY_CHAR_BOOSTERS = 'emc_char_boosters';   // Record<charId, number (%)>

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
        droneCount: 5, yieldPerDrone: 50, droneCycle: 60,
        droneResidueChance: 0, droneResidueVolumeMultiplier: 0,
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
  } catch { return null; }
}

// Migrate single-character v1 ESI auth to the new multi-char array format
function migrateEsiV1(): { characters: StoredAuth[]; skillsMap: Record<number, StoredSkills> } | null {
  const authRaw   = localStorage.getItem('emc_esi_auth');
  const skillsRaw = localStorage.getItem('emc_esi_skills');
  if (!authRaw) return null;
  try {
    const auth: StoredAuth     = JSON.parse(authRaw);
    const skills: StoredSkills = skillsRaw ? JSON.parse(skillsRaw) : { skills: {}, fetchedAt: 0 };
    localStorage.removeItem('emc_esi_auth');
    localStorage.removeItem('emc_esi_skills');
    return { characters: [auth], skillsMap: { [auth.characterId]: skills } };
  } catch { return null; }
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}

function initState() {
  const migrated = migrateV1();
  const ships    = migrated?.ships   ?? loadJSON<ShipProfile[]>(KEY_SHIPS, []);
  const fleets   = migrated?.fleets  ?? loadJSON<FleetProfile[]>(KEY_FLEETS, []);
  const activeId = localStorage.getItem(KEY_ACTIVE);
  if (migrated) {
    localStorage.setItem(KEY_SHIPS, JSON.stringify(ships));
    localStorage.setItem(KEY_FLEETS, JSON.stringify(fleets));
  }

  const esiMigrated = migrateEsiV1();
  const characters  = esiMigrated?.characters ?? loadJSON<StoredAuth[]>(KEY_CHARACTERS, []);
  const skillsMap   = esiMigrated?.skillsMap  ?? loadJSON<Record<number, StoredSkills>>(KEY_SKILLS, {});
  if (esiMigrated) {
    localStorage.setItem(KEY_CHARACTERS, JSON.stringify(characters));
    localStorage.setItem(KEY_SKILLS, JSON.stringify(skillsMap));
  }

  const activeCharId    = Number(localStorage.getItem(KEY_ACTIVE_CHAR)) || characters[0]?.characterId || null;
  const charAssignments = loadJSON<Record<number, string>>(KEY_CHAR_ASSIGN, {});
  const charFits        = loadJSON<Record<number, CharacterFit[]>>(KEY_CHAR_FITS, {});
  const charSelectedFit = loadJSON<Record<number, string>>(KEY_CHAR_SEL_FIT, {});
  const charImplants = loadJSON<Record<number, number[]>>(KEY_CHAR_IMPLANTS, {});
  const charBoosters = loadJSON<Record<number, number>>(KEY_CHAR_BOOSTERS, {});

  // Reconcile: if a character has fits but charSelectedFit is missing or
  // points to a deleted fit, auto-select the first fit so Overview works.
  for (const [key, fits] of Object.entries(charFits)) {
    if (!Array.isArray(fits) || fits.length === 0) continue;
    const selId = (charSelectedFit as Record<string, string>)[key];
    const valid = selId && fits.some((f) => f.id === selId);
    if (!valid) (charSelectedFit as Record<string, string>)[key] = fits[0].id;
  }

  return { ships, fleets, activeId, characters, skillsMap, activeCharId, charAssignments, charFits, charSelectedFit, charImplants, charBoosters };
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const init = initState();
  const [ships,     setShips]     = useState<ShipProfile[]>(init.ships);
  const [fleets,    setFleets]    = useState<FleetProfile[]>(init.fleets);
  const [activeId,  setActiveId]  = useState<string | null>(init.activeId);
  const [asteroids, setAsteroids] = useState<AsteroidRow[]>(() => {
    // Restore last scan from localStorage on first load so prices fetch immediately
    const saved = localStorage.getItem('emc_scan_text');
    if (!saved) return [];
    try { const rows = parseScan(saved); return rows.length > 0 ? rows : []; }
    catch { return []; }
  });

  // Multi-character ESI state
  const [characters,    setCharacters]    = useState<StoredAuth[]>(init.characters);
  const [skillsMap,     setSkillsMap]     = useState<Record<number, StoredSkills>>(init.skillsMap);
  const [activeCharId,  setActiveCharId]  = useState<number | null>(init.activeCharId as number | null);
  const [charAssignments,  setCharAssignments]  = useState<Record<number, string>>(init.charAssignments);
  const [charFits,         setCharFits]         = useState<Record<number, CharacterFit[]>>(init.charFits);
  const [charSelectedFit,  setCharSelectedFit]  = useState<Record<number, string>>(init.charSelectedFit);
  const [charImplants, setCharImplants] = useState<Record<number, number[]>>(init.charImplants);
  const [charBoosters, setCharBoosters] = useState<Record<number, number>>(init.charBoosters);
  const [sessionFleet,     setSessionFleet]     = useState<FleetProfile | null>(null);
  const [marketPrices,     setMarketPrices]     = useState<Record<number, number>>({});
  const [pricesLoading,    setPricesLoading]    = useState(false);
  const priceRetryRef = useRef<{ count: number; timer: ReturnType<typeof setTimeout> | null }>({
    count: 0, timer: null,
  });

  // Persist
  useEffect(() => { localStorage.setItem(KEY_SHIPS,  JSON.stringify(ships));  }, [ships]);
  useEffect(() => { localStorage.setItem(KEY_FLEETS, JSON.stringify(fleets)); }, [fleets]);
  useEffect(() => {
    if (activeId) localStorage.setItem(KEY_ACTIVE, activeId);
    else localStorage.removeItem(KEY_ACTIVE);
  }, [activeId]);
  useEffect(() => { localStorage.setItem(KEY_CHARACTERS, JSON.stringify(characters)); }, [characters]);
  useEffect(() => { localStorage.setItem(KEY_SKILLS, JSON.stringify(skillsMap)); }, [skillsMap]);
  useEffect(() => { localStorage.setItem(KEY_CHAR_IMPLANTS, JSON.stringify(charImplants)); }, [charImplants]);
  useEffect(() => { localStorage.setItem(KEY_CHAR_BOOSTERS, JSON.stringify(charBoosters)); }, [charBoosters]);
  useEffect(() => {
    if (activeCharId) localStorage.setItem(KEY_ACTIVE_CHAR, String(activeCharId));
    else localStorage.removeItem(KEY_ACTIVE_CHAR);
  }, [activeCharId]);
  useEffect(() => { localStorage.setItem(KEY_CHAR_ASSIGN,  JSON.stringify(charAssignments));  }, [charAssignments]);
  useEffect(() => { localStorage.setItem(KEY_CHAR_FITS,    JSON.stringify(charFits));         }, [charFits]);
  useEffect(() => { localStorage.setItem(KEY_CHAR_SEL_FIT, JSON.stringify(charSelectedFit));  }, [charSelectedFit]);

  // Fetch Jita prices whenever the asteroid list changes; retry silently for missing (0-price) IDs
  useEffect(() => {
    if (asteroids.length === 0) return;

    const typeIds = [...new Set(
      asteroids.flatMap((a) => [
        getOreTypeId(a.oreName),
        getCompressedTypeId(a.oreName),
      ]).filter((id): id is number => id !== null)
    )];
    if (typeIds.length === 0) return;

    // Reset retry state for new scan
    if (priceRetryRef.current.timer !== null) clearTimeout(priceRetryRef.current.timer);
    priceRetryRef.current = { count: 0, timer: null };

    function scheduleRetry(missingIds: number[]): void {
      const attempt = priceRetryRef.current.count;
      if (attempt >= 5) return; // 3×5min + 2×20min exhausted
      const delayMs = attempt < 3 ? 5 * 60 * 1000 : 20 * 60 * 1000;
      priceRetryRef.current.timer = setTimeout(() => {
        priceRetryRef.current.count += 1;
        priceRetryRef.current.timer = null;
        purgeMissingFromCache(missingIds);
        fetchJitaPrices(missingIds)
          .then((prices) => {
            setMarketPrices((prev) => ({ ...prev, ...prices }));
            const stillMissing = missingIds.filter((id) => prices[id] === 0);
            if (stillMissing.length > 0) scheduleRetry(stillMissing);
          })
          .catch((err) => {
            console.warn('Market price retry failed:', err);
            scheduleRetry(missingIds); // retry again on network error
          });
      }, delayMs);
    }

    setPricesLoading(true);
    fetchJitaPrices(typeIds)
      .then((prices) => {
        setMarketPrices(prices);
        const missingIds = typeIds.filter((id) => prices[id] === 0);
        if (missingIds.length > 0) scheduleRetry(missingIds);
      })
      .catch((err) => console.warn('Market price fetch failed:', err))
      .finally(() => setPricesLoading(false));

    return () => {
      if (priceRetryRef.current.timer !== null) {
        clearTimeout(priceRetryRef.current.timer);
        priceRetryRef.current.timer = null;
      }
    };
  }, [asteroids]);

  // ── Shared helper: refresh token if expired, then fetch skills ───────────────
  // Returns an error string on failure, or null on success.
  async function refreshAndFetchSkills(char: StoredAuth): Promise<string | null> {
    let auth = char;
    const expired = isTokenExpired(auth);
    console.log(`[ESI] refreshAndFetchSkills — char: ${char.characterName}, expired: ${expired}, hasRefreshToken: ${!!auth.refreshToken}`);

    // If the token is expired, try to use the refresh token
    if (expired) {
      if (!auth.refreshToken) {
        // No refresh token — this session was created before offline_access scope
        // was added. User must re-login to get a refresh token.
        return 'Token expired. Please re-login with EVE to get a fresh token.';
      }
      try {
        const fresh = await refreshAccessToken(auth);
        auth = { ...auth, ...fresh };
        setCharacters((prev) =>
          prev.map((c) => (c.characterId === auth.characterId ? auth : c))
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return `Token refresh failed: ${msg}`;
      }
    }

    try {
      const skills = await fetchSkills(auth.characterId, auth.accessToken);
      setSkillsMap((prev) => ({ ...prev, [auth.characterId]: skills }));
      return null; // success
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return `Skill fetch failed: ${msg}`;
    }
  }

  // On mount: refresh skills only if missing or older than 30 minutes
  const STALE_MS = 30 * 60 * 1000;
  useEffect(() => {
    for (const char of characters) {
      const cached = skillsMap[char.characterId];
      if (!cached || Date.now() - cached.fetchedAt > STALE_MS) {
        refreshAndFetchSkills(char);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Background skill refresh every 30 minutes (also handles token refresh)
  useEffect(() => {
    const interval = setInterval(() => {
      for (const char of characters) {
        const skills = skillsMap[char.characterId];
        if (!skills || areSkillsStale(skills)) {
          refreshAndFetchSkills(char).catch(() => {});
        }
      }
    }, 30 * 60 * 1000); // check every 30 min
    return () => clearInterval(interval);
  }, [characters, skillsMap]);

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
    const remaining = fleets.filter((x) => x.id !== id);
    setFleets(remaining);
    if (activeId === id) setActiveId(remaining[0]?.id ?? null);
  }

  // ESI handlers
  function handleEsiSuccess(auth: StoredAuth, skills: StoredSkills) {
    setCharacters((prev) => {
      const exists = prev.find((c) => c.characterId === auth.characterId);
      return exists
        ? prev.map((c) => (c.characterId === auth.characterId ? auth : c))
        : [...prev, auth];
    });
    setSkillsMap((prev) => ({ ...prev, [auth.characterId]: skills }));
    setActiveCharId(auth.characterId);
  }

  function handleLogoutChar(charId: number) {
    setCharacters((prev) => {
      const remaining = prev.filter((c) => c.characterId !== charId);
      if (activeCharId === charId) setActiveCharId(remaining[0]?.characterId ?? null);
      return remaining;
    });
    setSkillsMap((prev)    => { const m = { ...prev }; delete m[charId]; return m; });
    setCharImplants((prev) => { const m = { ...prev }; delete m[charId]; return m; });
    setCharBoosters((prev) => { const m = { ...prev }; delete m[charId]; return m; });
    setCharAssignments((prev)  => { const m = { ...prev }; delete m[charId]; return m; });
    setCharFits((prev)         => { const m = { ...prev }; delete m[charId]; return m; });
    setCharSelectedFit((prev)  => { const m = { ...prev }; delete m[charId]; return m; });
  }

  function handleSetCharImplants(charId: number, implants: number[]) {
    setCharImplants((prev) => ({ ...prev, [charId]: implants }));
  }

  function handleSetBooster(charId: number, pct: number) {
    setCharBoosters((prev) => ({ ...prev, [charId]: pct }));
  }

  function handleAssignShip(charId: number, shipProfileId: string) {
    setCharAssignments((prev) => ({ ...prev, [charId]: shipProfileId }));
  }

  // Character fit handlers
  function handleAddCharFit(charId: number, fit: CharacterFit, shipProfile: ShipProfile) {
    addShip(shipProfile);
    setCharFits((prev) => ({
      ...prev,
      [charId]: [...(prev[charId] ?? []), fit],
    }));
    // auto-select the new fit
    setCharSelectedFit((prev) => ({ ...prev, [charId]: fit.id }));
  }

  function handleRemoveCharFit(charId: number, fitId: string) {
    // Compute remaining fits first so both setters agree on the new list
    const remaining = (charFits[charId] ?? []).filter((f) => f.id !== fitId);
    setCharFits((prev) => ({ ...prev, [charId]: remaining }));
    setCharSelectedFit((prev) => {
      // If a different fit was selected, keep it (but verify it still exists)
      const currentSel = prev[charId];
      if (currentSel && currentSel !== fitId) {
        return remaining.some((f) => f.id === currentSel)
          ? prev
          : { ...prev, [charId]: remaining[0]?.id ?? '' };
      }
      // The removed fit was selected — pick the next one
      const next = remaining[0]?.id ?? '';
      return { ...prev, [charId]: next };
    });
  }

  function handleSelectCharFit(charId: number, fitId: string) {
    setCharSelectedFit((prev) => ({ ...prev, [charId]: fitId }));
  }

  const activeFleet    = fleets.find((f) => f.id === activeId) ?? null;
  const displayFleet   = sessionFleet ?? activeFleet;
  const activeSkills   = activeCharId ? (skillsMap[activeCharId] ?? null) : null;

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
          <EsiLogin
            characters={characters}
            activeCharId={activeCharId}
            onSetActive={setActiveCharId}
            onLogoutChar={handleLogoutChar}
          />
        </div>
      </header>

      <main className="app-main">
        <div className="left-col">
          <LeftPanel
            ships={ships}
            fleets={fleets}
            activeFleetId={activeId}
            esiSkills={activeSkills}
            characters={characters}
            skillsMap={skillsMap}
            charImplants={charImplants}
            charBoosters={charBoosters}
            charAssignments={charAssignments}
            onSelectFleet={setActiveId}
            onAddShip={addShip}
            onEditShip={editShip}
            onDeleteShip={deleteShip}
            onAddFleet={addFleet}
            onEditFleet={editFleet}
            onDeleteFleet={deleteFleet}
            onLogoutChar={handleLogoutChar}
            onAssignShip={handleAssignShip}
            charFits={charFits}
            charSelectedFit={charSelectedFit}
            onAddCharFit={handleAddCharFit}
            onRemoveCharFit={handleRemoveCharFit}
            onSelectCharFit={handleSelectCharFit}
            onAddFleetFromChar={addFleet}
            onSetSessionFleet={setSessionFleet}
            onParsed={setAsteroids}
            marketPrices={marketPrices}
            pricesLoading={pricesLoading}
            onSetCharImplants={handleSetCharImplants}
            onSetBooster={handleSetBooster}
            onRefreshAllSkills={async () => {
              const results = await Promise.all(characters.map((c) => refreshAndFetchSkills(c)));
              const errors  = results.filter((r): r is string => r !== null);
              if (errors.length > 0) throw new Error(errors.join('\n'));
            }}
          />
        </div>
        <div className="right-col">
          <ResultsTable
            asteroids={asteroids}
            fleet={displayFleet}
            shipProfiles={ships}
            marketPrices={marketPrices}
            pricesLoading={pricesLoading}
            skillsMap={skillsMap}
            charImplants={charImplants}
            charBoosters={charBoosters}
          />
        </div>
      </main>
    </div>
  );
}
