import { useState, useEffect, useRef } from 'react';
import type { ShipProfile, FleetProfile, AsteroidRow, TheoryChar, TheoryBooster } from './types';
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
import { lookupModule } from './data/miningModules';
import { getHullBonus } from './data/shipHullBonuses';
import './styles/app.css';
import { browserStore } from './services/persistence/browserStore';

// ── localStorage keys ─────────────────────────────────────────────────────────
const KEY_SHIPS        = 'emc_ship_profiles';
const KEY_FLEETS       = 'emc_fleet_profiles';
const KEY_ACTIVE       = 'emc_active_fleet_id';
const KEY_CHARACTERS   = 'emc_esi_characters';          // StoredAuth[]
const KEY_SKILLS       = 'emc_esi_skills_map';          // Record<charId, StoredSkills>
const KEY_ACTIVE_CHAR   = 'emc_esi_active_char_id';      // number (as string)
const KEY_CHAR_ASSIGN   = 'emc_char_assignments';        // Record<charId, shipProfileId>
const KEY_CHAR_IMPLANTS = 'emc_char_implants';           // Record<charId, number[]>
const KEY_CHAR_BOOSTERS  = 'emc_char_boosters';           // Record<charId, number (%)>
const KEY_THEORY_CHARS   = 'emc_theory_chars';            // TheoryChar[]
const KEY_THEORY_BOOSTER = 'emc_theory_booster';          // TheoryBooster

// ── Migration from v1 flat FleetProfile format ────────────────────────────────
function migrateV1(): { ships: ShipProfile[]; fleets: FleetProfile[] } | null {
  const raw = browserStore.getItem('emc_profiles');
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
    browserStore.removeItem('emc_profiles');
    browserStore.removeItem('emc_active_profile_id');
    return { ships, fleets };
  } catch { return null; }
}

// Migrate single-character v1 ESI auth to the new multi-char array format
function migrateEsiV1(): { characters: StoredAuth[]; skillsMap: Record<number, StoredSkills> } | null {
  const authRaw   = browserStore.getItem('emc_esi_auth');
  const skillsRaw = browserStore.getItem('emc_esi_skills');
  if (!authRaw) return null;
  try {
    const auth: StoredAuth     = JSON.parse(authRaw);
    const skills: StoredSkills = skillsRaw ? JSON.parse(skillsRaw) : { skills: {}, fetchedAt: 0 };
    browserStore.removeItem('emc_esi_auth');
    browserStore.removeItem('emc_esi_skills');
    return { characters: [auth], skillsMap: { [auth.characterId]: skills } };
  } catch { return null; }
}

// ── Migration: re-resolve module stats from current library ──────────────────
// Ensures baseTurretYield/turretCycle/critChance/critBonusYield and cargoSize
// stay in sync with the module library even when entries are corrected.
function migrateModuleStats(ships: ShipProfile[]): { ships: ShipProfile[]; changed: boolean } {
  let changed = false;
  const patched = ships.map((ship) => {
    let s = { ...ship };

    // Re-resolve turret module stats if a module name is stored
    if (s.turretModuleName) {
      const mod = lookupModule(s.turretModuleName);
      if (mod) {
        if (
          s.baseTurretYield !== mod.baseYield ||
          s.turretCycle     !== mod.cycleTime  ||
          s.critChance      !== mod.critChance  ||
          s.critBonusYield  !== mod.critBonusYield
        ) {
          s = {
            ...s,
            baseTurretYield: mod.baseYield,
            yieldPerTurret:  mod.baseYield,   // reset to raw; skills applied at calc time
            turretCycle:     mod.cycleTime,
            critChance:      mod.critChance,
            critBonusYield:  mod.critBonusYield,
          };
          changed = true;
        }
      }
    }

    // Re-sync cargoSize from hull bonus table
    const hull = getHullBonus(s.shipType);
    if (hull && s.cargoSize !== hull.cargoM3) {
      s = { ...s, cargoSize: hull.cargoM3 };
      changed = true;
    }

    return s;
  });
  return { ships: patched, changed };
}

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = browserStore.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}

function initState() {
  const migrated = migrateV1();
  let   ships    = migrated?.ships   ?? loadJSON<ShipProfile[]>(KEY_SHIPS, []);
  const fleets   = migrated?.fleets  ?? loadJSON<FleetProfile[]>(KEY_FLEETS, []);
  const activeId = browserStore.getItem(KEY_ACTIVE);
  if (migrated) {
    browserStore.setItem(KEY_SHIPS, JSON.stringify(ships));
    browserStore.setItem(KEY_FLEETS, JSON.stringify(fleets));
  }

  // Re-resolve module stats and cargo from the current library (handles corrections)
  const modMigration = migrateModuleStats(ships);
  if (modMigration.changed) {
    ships = modMigration.ships;
    browserStore.setItem(KEY_SHIPS, JSON.stringify(ships));
  }

  const esiMigrated = migrateEsiV1();
  const characters  = esiMigrated?.characters ?? loadJSON<StoredAuth[]>(KEY_CHARACTERS, []);
  const skillsMap   = esiMigrated?.skillsMap  ?? loadJSON<Record<number, StoredSkills>>(KEY_SKILLS, {});
  if (esiMigrated) {
    browserStore.setItem(KEY_CHARACTERS, JSON.stringify(characters));
    browserStore.setItem(KEY_SKILLS, JSON.stringify(skillsMap));
  }

  const activeCharId    = Number(browserStore.getItem(KEY_ACTIVE_CHAR)) || characters[0]?.characterId || null;
  const charAssignments = loadJSON<Record<number, string>>(KEY_CHAR_ASSIGN, {});
  const charImplants    = loadJSON<Record<number, number[]>>(KEY_CHAR_IMPLANTS, {});
  const charBoosters    = loadJSON<Record<number, number>>(KEY_CHAR_BOOSTERS, {});

  const theoryChars = loadJSON<TheoryChar[]>(KEY_THEORY_CHARS, []);
  const rawBooster  = loadJSON<Partial<TheoryBooster>>(KEY_THEORY_BOOSTER, {});
  // Migrate old burstModule keys: field_i/ii → optim_i/ii, preserve_i/ii → effic_i/ii
  const burstModuleKeyMap: Record<string, string> = {
    field_i: 'optim_i', field_ii: 'optim_ii',
    preserve_i: 'effic_i', preserve_ii: 'effic_ii',
  };
  const migratedBurstModule = burstModuleKeyMap[rawBooster.burstModule as string] ?? rawBooster.burstModule ?? 'none';
  // Migrate old format (had miningForemanLevel / yieldBonus / burstType) to new skill-based format
  const theoryBooster: TheoryBooster = {
    enabled:         rawBooster.enabled         ?? false,
    shipType:        rawBooster.shipType         ?? 'none',
    burstModule:     migratedBurstModule         as TheoryBooster['burstModule'],
    launcherTier:    rawBooster.launcherTier     ?? 'ii',
    industrialCore:  rawBooster.industrialCore   ?? 'none',
    mindlinkSlotted: rawBooster.mindlinkSlotted  ?? false,
    skills:          rawBooster.skills           ?? {},
  };

  return { ships, fleets, activeId, characters, skillsMap, activeCharId, charAssignments, charImplants, charBoosters, theoryChars, theoryBooster };
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const init = initState();
  const [ships,     setShips]     = useState<ShipProfile[]>(init.ships);
  const [fleets,    setFleets]    = useState<FleetProfile[]>(init.fleets);
  const [activeId,  setActiveId]  = useState<string | null>(init.activeId);
  const [asteroids, setAsteroids] = useState<AsteroidRow[]>(() => {
    const saved = browserStore.getItem('emc_scan_text');
    if (!saved) return [];
    try { const rows = parseScan(saved); return rows.length > 0 ? rows : []; }
    catch { return []; }
  });

  // Multi-character ESI state
  const [characters,       setCharacters]       = useState<StoredAuth[]>(init.characters);
  const [skillsMap,        setSkillsMap]        = useState<Record<number, StoredSkills>>(init.skillsMap);
  const [activeCharId,     setActiveCharId]     = useState<number | null>(init.activeCharId as number | null);
  const [charAssignments,  setCharAssignments]  = useState<Record<number, string>>(init.charAssignments);
  const [charImplants,     setCharImplants]     = useState<Record<number, number[]>>(init.charImplants);
  const [charBoosters,     setCharBoosters]     = useState<Record<number, number>>(init.charBoosters);
  const [sessionFleet,     setSessionFleet]     = useState<FleetProfile | null>(null);
  const [theoryChars,      setTheoryChars]      = useState<TheoryChar[]>(init.theoryChars);
  const [theoryBooster,    setTheoryBooster]    = useState<TheoryBooster>(init.theoryBooster);
  // Theory session: synthetic fleet+skills pushed up from TheoryCraftingTab when that tab is active
  const [theorySession,    setTheorySession]    = useState<{
    fleet:     FleetProfile;
    skillsMap: Record<number, StoredSkills>;
    implants:  Record<number, number[]>;
    boosters:  Record<number, number>;
  } | null>(null);
  const [marketPrices,     setMarketPrices]     = useState<Record<number, number>>({});
  const [pricesLoading,    setPricesLoading]    = useState(false);
  const priceRetryRef = useRef<{ count: number; timer: ReturnType<typeof setTimeout> | null }>({
    count: 0, timer: null,
  });

  // Persist
  useEffect(() => { browserStore.setItem(KEY_SHIPS,  JSON.stringify(ships));  }, [ships]);
  useEffect(() => { browserStore.setItem(KEY_FLEETS, JSON.stringify(fleets)); }, [fleets]);
  useEffect(() => {
    if (activeId) browserStore.setItem(KEY_ACTIVE, activeId);
    else browserStore.removeItem(KEY_ACTIVE);
  }, [activeId]);
  useEffect(() => { browserStore.setItem(KEY_CHARACTERS, JSON.stringify(characters)); }, [characters]);
  useEffect(() => { browserStore.setItem(KEY_SKILLS, JSON.stringify(skillsMap)); }, [skillsMap]);
  useEffect(() => { browserStore.setItem(KEY_CHAR_IMPLANTS, JSON.stringify(charImplants)); }, [charImplants]);
  useEffect(() => { browserStore.setItem(KEY_CHAR_BOOSTERS, JSON.stringify(charBoosters)); }, [charBoosters]);
  useEffect(() => {
    if (activeCharId) browserStore.setItem(KEY_ACTIVE_CHAR, String(activeCharId));
    else browserStore.removeItem(KEY_ACTIVE_CHAR);
  }, [activeCharId]);
  useEffect(() => { browserStore.setItem(KEY_CHAR_ASSIGN,    JSON.stringify(charAssignments)); }, [charAssignments]);
  useEffect(() => { browserStore.setItem(KEY_THEORY_CHARS,   JSON.stringify(theoryChars));   }, [theoryChars]);
  useEffect(() => { browserStore.setItem(KEY_THEORY_BOOSTER, JSON.stringify(theoryBooster)); }, [theoryBooster]);

  // Fetch Jita prices whenever the asteroid list changes; retry for missing IDs
  useEffect(() => {
    if (asteroids.length === 0) return;

    const typeIds = [...new Set(
      asteroids.flatMap((a) => [
        getOreTypeId(a.oreName),
        getCompressedTypeId(a.oreName),
      ]).filter((id): id is number => id !== null)
    )];
    if (typeIds.length === 0) return;

    if (priceRetryRef.current.timer !== null) clearTimeout(priceRetryRef.current.timer);
    priceRetryRef.current = { count: 0, timer: null };

    function scheduleRetry(missingIds: number[]): void {
      const attempt = priceRetryRef.current.count;
      if (attempt >= 5) return;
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
            scheduleRetry(missingIds);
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
  async function refreshAndFetchSkills(char: StoredAuth): Promise<string | null> {
    let auth = char;
    const expired = isTokenExpired(auth);
    console.log(`[ESI] refreshAndFetchSkills — char: ${char.characterName}, expired: ${expired}, hasRefreshToken: ${!!auth.refreshToken}`);

    if (expired) {
      if (!auth.refreshToken) {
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
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return `Skill fetch failed: ${msg}`;
    }
  }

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

  useEffect(() => {
    const interval = setInterval(() => {
      for (const char of characters) {
        const skills = skillsMap[char.characterId];
        if (!skills || areSkillsStale(skills)) {
          refreshAndFetchSkills(char).catch(() => {});
        }
      }
    }, 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, [characters, skillsMap]);

  // Ship CRUD
  function addShip(s: ShipProfile)  { setShips((p) => [...p, s]); }
  function editShip(s: ShipProfile) { setShips((p) => p.map((x) => (x.id === s.id ? s : x))); }
  function deleteShip(id: string) {
    setShips((p) => p.filter((x) => x.id !== id));
    setFleets((p) => p.map((f) => ({ ...f, entries: f.entries.filter((e) => e.shipProfileId !== id) })));
    // Remove assignment if the assigned ship is deleted
    setCharAssignments((prev) => {
      const next = { ...prev };
      for (const [charId, shipId] of Object.entries(next)) {
        if (shipId === id) delete next[Number(charId)];
      }
      return next;
    });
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
    setSkillsMap((prev)       => { const m = { ...prev }; delete m[charId]; return m; });
    setCharImplants((prev)    => { const m = { ...prev }; delete m[charId]; return m; });
    setCharBoosters((prev)    => { const m = { ...prev }; delete m[charId]; return m; });
    setCharAssignments((prev) => { const m = { ...prev }; delete m[charId]; return m; });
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

  const activeFleet  = fleets.find((f) => f.id === activeId) ?? null;
  const displayFleet = sessionFleet ?? activeFleet;

  // When theory tab is active, right-col uses the synthetic fleet + its own skillsMap/implants/boosters
  const resultsFleet    = theorySession?.fleet     ?? displayFleet;
  const resultsSkills   = theorySession?.skillsMap ?? skillsMap;
  const resultsImplants = theorySession?.implants  ?? charImplants;
  const resultsBoosters = theorySession?.boosters  ?? charBoosters;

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
            onAddFleetFromChar={addFleet}
            onSetSessionFleet={setSessionFleet}
            onParsed={setAsteroids}
            marketPrices={marketPrices}
            pricesLoading={pricesLoading}
            onSetCharImplants={handleSetCharImplants}
            onSetBooster={handleSetBooster}
            theoryChars={theoryChars}
            theoryBooster={theoryBooster}
            asteroids={asteroids}
            onSetTheoryChars={setTheoryChars}
            onSetTheoryBooster={setTheoryBooster}
            onSetTheorySession={setTheorySession}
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
            fleet={resultsFleet}
            shipProfiles={ships}
            marketPrices={marketPrices}
            pricesLoading={pricesLoading}
            skillsMap={resultsSkills}
            charImplants={resultsImplants}
            charBoosters={resultsBoosters}
          />
        </div>
      </main>
    </div>
  );
}
