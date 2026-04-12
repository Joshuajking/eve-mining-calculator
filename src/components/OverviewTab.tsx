import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { FleetProfile, ShipProfile, AsteroidRow, TheoryChar, TheoryBooster } from '../types';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import { computeFleetStats, formatVolume, formatTime, formatISK } from '../utils/calculations';
import { parseScan, detectScanType } from '../utils/parseScan';
import { getOreTypeId } from '../data/oreTypeIds';
import { getHullBonus } from '../data/shipHullBonuses';
import { SKILL_IDS } from '../data/skillIds';
import { getCompressedTypeId, COMPRESSION_RATIO } from '../data/compressedOreIds';
import TheoryCraftingTab from './TheoryCraftingTab';
import { browserStore } from '../services/persistence/browserStore';

interface Props {
  // fleet mode
  fleets:        FleetProfile[];
  ships:         ShipProfile[];
  activeFleetId: string | null;
  onSelectFleet: (id: string) => void;
  // character mode
  characters:       StoredAuth[];
  charAssignments:  Record<number, string>;
  // session fleet (built from chars) — lifted to parent for ResultsTable
  onSetSessionFleet: (f: FleetProfile | null) => void;
  // scan
  onParsed: (rows: AsteroidRow[]) => void;
  // market prices for ore snapshot
  marketPrices:  Record<number, number>;
  pricesLoading: boolean;
  skillsMap:    Record<number, StoredSkills>;
  charImplants: Record<number, number[]>;
  charBoosters: Record<number, number>;
  // theorycrafting mode
  theoryChars:         TheoryChar[];
  theoryBooster:       TheoryBooster;
  onSetTheoryChars:    (chars: TheoryChar[]) => void;
  onSetTheoryBooster:  (booster: TheoryBooster) => void;
  onSetTheorySession:  (session: {
    fleet: FleetProfile;
    skillsMap: Record<number, StoredSkills>;
    implants: Record<number, number[]>;
    boosters: Record<number, number>;
  } | null) => void;
}

type Mode = 'fleet' | 'characters' | 'theorycrafting';
type SnapCol = 'ore' | 'iskPerM3' | 'volumeM3' | 'timeSeconds' | 'scanISK' | 'jitaISK' | 'compressedISK';
type ScanType = ReturnType<typeof detectScanType>;
const KEY_OVERVIEW_MODE = 'emc_overview_mode';
const VALID_MODES: Mode[] = ['fleet', 'characters', 'theorycrafting'];

/**
 * Returns true if the ship's modules are appropriate for the scanned resource.
 * Used to show a per-character compatibility badge.
 */
function canMineResource(ship: ShipProfile | null | undefined, scanType: ScanType): boolean {
  if (!ship) return false;
  const tmod = (ship.turretModuleName ?? '').toLowerCase();
  const isIceTurret = tmod.includes('ice') || tmod.includes('harvester');
  const isGasTurret = tmod.includes('gas') || tmod.includes('scoop');
  const isOreTurret = ship.turretsEnabled && !isIceTurret && !isGasTurret;
  if (scanType === 'ice bodies')  return isIceTurret;
  if (scanType === 'gas clouds')  return isGasTurret;
  // ore / moon chunks: strip miners, mining lasers, or drones
  return isOreTurret || ship.dronesEnabled;
}

/**
 * Returns human-readable warnings for skills a character needs but lacks
 * to fly their assigned ship and operate its mining module.
 */
function getMissingSkillWarnings(
  ship: ShipProfile | null | undefined,
  charSkills: Record<number, number> | undefined,
): string[] {
  if (!ship || !charSkills) return [];
  const warnings: string[] = [];
  const has = (id: number) => (charSkills[id] ?? 0) > 0;

  // Hull prerequisite: first hull skill must be ≥ 1 to even fly the ship
  const hull = ship.shipType ? getHullBonus(ship.shipType) : null;
  if (hull) {
    for (const s of hull.turretSkills) {
      if (!has(s.id)) {
        const label = Object.entries(SKILL_IDS).find(([, v]) => v === s.id)?.[0] ?? `skill ${s.id}`;
        warnings.push(`Missing ${label} (required to fly ${ship.shipType})`);
      }
    }
    for (const s of hull.droneSkills) {
      if (!has(s.id)) {
        const label = Object.entries(SKILL_IDS).find(([, v]) => v === s.id)?.[0] ?? `skill ${s.id}`;
        warnings.push(`Missing ${label} (required to fly ${ship.shipType})`);
      }
    }
  }

  // Module prerequisite: skill needed to activate the fitted mining module
  const tmod = (ship.turretModuleName ?? '').toLowerCase();
  if (tmod.includes('ice') || tmod.includes('harvester')) {
    if (!has(SKILL_IDS.IceHarvesting)) warnings.push('Missing Ice Harvesting (required for ice harvesters)');
  } else if (tmod.includes('gas') || tmod.includes('scoop')) {
    if (!has(SKILL_IDS.GasCloudHarvesting)) warnings.push('Missing Gas Cloud Harvesting (required for gas scoops)');
  } else if (tmod.length > 0) {
    if (!has(SKILL_IDS.Mining)) warnings.push('Missing Mining (required for mining lasers/strip miners)');
  }

  if (ship.dronesEnabled && !has(SKILL_IDS.MiningDroneOperation)) {
    warnings.push('Missing Mining Drone Operation (required for mining drones)');
  }

  return warnings;
}

/** Compact volume: 1,234,567 → "1.235M m³",  45,000 → "45.0k m³" */
function formatVolumeShort(m3: number): string {
  if (m3 >= 1_000_000) return (m3 / 1_000_000).toFixed(3).replace(/\.?0+$/, '') + 'M m³';
  if (m3 >= 1_000)     return (m3 / 1_000).toFixed(1) + 'k m³';
  return m3.toFixed(0) + ' m³';
}


export default function OverviewTab({
  fleets, ships, activeFleetId, onSelectFleet,
  characters, charAssignments,
  onSetSessionFleet,
  onParsed,
  marketPrices, pricesLoading, skillsMap,
  charImplants, charBoosters,
  theoryChars, theoryBooster,
  onSetTheoryChars, onSetTheoryBooster, onSetTheorySession,
}: Props) {
  const [mode, setMode] = useState<Mode>(() => {
    const saved = browserStore.getItem(KEY_OVERVIEW_MODE);
    return VALID_MODES.includes(saved as Mode) ? (saved as Mode) : 'fleet';
  });
  const [snapSort, setSnapSort] = useState<SnapCol>('iskPerM3');
  const [snapDir,  setSnapDir]  = useState<'asc' | 'desc'>('desc');

  function handleSnapSort(col: SnapCol) {
    if (snapSort === col) setSnapDir((d) => d === 'asc' ? 'desc' : 'asc');
    else { setSnapSort(col); setSnapDir(col === 'ore' ? 'asc' : 'desc'); }
  }

  // ── Scan state (scanText persisted across refreshes) ───────────────────────
  const [scanText,  setScanText]  = useState(() => browserStore.getItem('emc_scan_text') ?? '');
  const [parsed,    setParsed]    = useState<AsteroidRow[] | null>(() => {
    const saved = browserStore.getItem('emc_scan_text');
    if (!saved) return null;
    try {
      const rows = parseScan(saved);
      return rows.length > 0 ? rows : null;
    } catch { return null; }
  });
  const [scanError, setScanError] = useState('');

  // ── Character session state ─────────────────────────────────────────────────
  const [checkedCharIds, setCheckedCharIds] = useState<Set<number>>(new Set());

  // When characters list changes (login/logout), prune checked set
  useEffect(() => {
    setCheckedCharIds((prev) => {
      const validIds = new Set(characters.map((c) => c.characterId));
      const pruned   = new Set([...prev].filter((id) => validIds.has(id)));
      return pruned.size !== prev.size ? pruned : prev;
    });
  }, [characters]);

  // Returns the assigned ShipProfile ID for a character
  function resolveCharShip(charId: number): string | null {
    return charAssignments[charId] ?? null;
  }

  function switchMode(m: Mode) {
    onSetTheorySession(null);

    if (m === 'fleet') {
      setCheckedCharIds(new Set());
      onSetSessionFleet(null);
    } else if (m === 'characters') {
      // auto-check all chars that have a selected fit or ship assignment
      const ids = characters
        .filter((c) => !!resolveCharShip(c.characterId))
        .map((c) => c.characterId);
      setCheckedCharIds(new Set(ids));
    } else {
      setCheckedCharIds(new Set());
      onSetSessionFleet(null);
    }
    setMode(m);
  }

  function toggleChar(charId: number) {
    setCheckedCharIds((prev) => {
      const next = new Set(prev);
      if (next.has(charId)) next.delete(charId);
      else next.add(charId);
      return next;
    });
  }

  // ── Build ephemeral fleet from checked characters ───────────────────────────
  const ephemeralFleet = useMemo<FleetProfile | null>(() => {
    if (mode !== 'characters' || checkedCharIds.size === 0) return null;
    const entries = [...checkedCharIds]
      .map((charId) => {
        const assigned = charAssignments[charId];
        return assigned ? { shipProfileId: assigned, count: 1, charId } : null;
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    if (entries.length === 0) return null;
    return {
      id:      '__session__',
      name:    'Character Session',
      entries,
      boost:   { active: false, cycleTimeReduction: 0, yieldBonus: 0, extraTurrets: 0, residueReduction: 0 },
    };
  }, [mode, checkedCharIds, charAssignments]);

  // Lift session fleet up whenever it changes
  useEffect(() => {
    onSetSessionFleet(ephemeralFleet);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ephemeralFleet]);

  // Also clear on unmount
  useEffect(() => () => { onSetSessionFleet(null); }, []); // eslint-disable-line

  // Persist scan text to localStorage whenever it changes
  useEffect(() => {
    if (scanText) browserStore.setItem('emc_scan_text', scanText);
    else browserStore.removeItem('emc_scan_text');
  }, [scanText]);

  useEffect(() => {
    browserStore.setItem(KEY_OVERVIEW_MODE, mode);
  }, [mode]);

  // On first mount, push any restored parsed rows up to the parent (ResultsTable)
  const onParsedRef = useCallback(onParsed, []); // eslint-disable-line
  useEffect(() => {
    if (parsed && parsed.length > 0) onParsedRef(parsed);
  }, []); // eslint-disable-line

  // ── Stats for display ───────────────────────────────────────────────────────
  const activeFleet = fleets.find((f) => f.id === activeFleetId) ?? null;
  const displayFleet = mode === 'fleet' ? activeFleet : mode === 'characters' ? ephemeralFleet : null;
  const stats = displayFleet ? computeFleetStats(displayFleet, ships, skillsMap, charImplants, charBoosters) : null;

  // ── Scan handlers ──────────────────────────────────────────────────────────
  function doParse(text: string) {
    if (!text.trim()) { setScanError('Paste your survey scanner data first.'); return; }
    const rows = parseScan(text);
    if (rows.length === 0) {
      setScanError('No asteroids found. Make sure you copied the full scanner output.');
      setParsed(null);
      return;
    }
    setScanError('');
    setParsed(rows);
    onParsed(rows);
  }

  function handleClear() {
    setScanText('');
    setParsed(null);
    setScanError('');
    browserStore.removeItem('emc_scan_text');
    onParsed([]);
  }

  const totalVol      = parsed?.reduce((s, r) => s + r.volumeM3,  0) ?? 0;
  const totalScanISK  = parsed?.reduce((s, r) => s + r.priceISK, 0) ?? 0;
  const scanType      = parsed ? detectScanType(parsed) : 'asteroids';

  // ── Ore snapshot: group by type, sum ISK + time columns ─────────────────────
  const oreSnapshot = useMemo(() => {
    if (!parsed || parsed.length === 0) return [];
    const depletionRate = stats?.fleetDepletionPerSec ?? 0;
    const map = new Map<string, { scanISK: number; jitaISK: number; compressedISK: number; volumeM3: number }>();
    for (const a of parsed) {
      const existing = map.get(a.oreName) ?? { scanISK: 0, jitaISK: 0, compressedISK: 0, volumeM3: 0 };
      const jitaId   = getOreTypeId(a.oreName);
      const jitaUnit = jitaId ? (marketPrices[jitaId] ?? 0) : 0;
      const cId      = getCompressedTypeId(a.oreName);
      const cPrice   = cId ? (marketPrices[cId] ?? 0) : 0;
      map.set(a.oreName, {
        scanISK:       existing.scanISK + a.priceISK,
        jitaISK:       existing.jitaISK + jitaUnit * a.quantity,
        compressedISK: existing.compressedISK + Math.floor(a.quantity / COMPRESSION_RATIO) * cPrice,
        volumeM3:      existing.volumeM3 + a.volumeM3,
      });
    }
    return [...map.entries()].map(([name, vals]) => {
      const bestISK  = vals.jitaISK > 0 ? vals.jitaISK : vals.scanISK;
      const iskPerM3 = vals.volumeM3 > 0 ? bestISK / vals.volumeM3 : 0;
      return {
        name,
        ...vals,
        iskPerM3,
        timeSeconds: depletionRate > 0 ? vals.volumeM3 / depletionRate : Infinity,
      };
    });
  }, [parsed, marketPrices, stats]);


  const sortedSnapshot = useMemo(() => {
    const r = [...oreSnapshot];
    const dir = snapDir === 'asc' ? 1 : -1;
    r.sort((a, b) => {
      if (snapSort === 'ore') return dir * a.name.localeCompare(b.name);
      return dir * (a[snapSort] - b[snapSort]);
    });
    return r;
  }, [oreSnapshot, snapSort, snapDir]);

  const snapshotQuick = useMemo(() => {
    if (oreSnapshot.length === 0) return null;

    const valueForRow = (row: (typeof oreSnapshot)[number]) => (row.jitaISK > 0 ? row.jitaISK : row.scanISK);
    const bestDensity = [...oreSnapshot].sort((a, b) => b.iskPerM3 - a.iskPerM3)[0];
    const lowApm = [...oreSnapshot].sort((a, b) => b.volumeM3 - a.volumeM3)[0];
    const bestPerSec = stats
      ? [...oreSnapshot]
          .filter((r) => Number.isFinite(r.timeSeconds) && r.timeSeconds > 0)
          .sort((a, b) => (valueForRow(b) / b.timeSeconds) - (valueForRow(a) / a.timeSeconds))[0]
      : null;

    const totalJita = oreSnapshot.reduce((s, r) => s + r.jitaISK, 0);
    const totalScan = oreSnapshot.reduce((s, r) => s + (r.jitaISK > 0 ? 0 : r.scanISK), 0);
    const totalCompressed = oreSnapshot.reduce((s, r) => s + r.compressedISK, 0);
    const totalValue = totalJita + totalScan;
    const totalTimeSeconds = stats
      ? oreSnapshot.reduce((s, r) => s + (Number.isFinite(r.timeSeconds) ? r.timeSeconds : 0), 0)
      : null;

    return {
      bestDensity,
      lowApm,
      bestPerSec,
      totalValue,
      totalCompressed,
      totalTimeSeconds,
    };
  }, [oreSnapshot, stats]);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="overview-tab">

      {/* ── Mode toggle ────────────────────────────────────────────────── */}
      <div className="overview-mode-toggle">
        <button
          className={`overview-mode-btn ${mode === 'fleet' ? 'active' : ''}`}
          onClick={() => switchMode('fleet')}
        >
          Fleet
        </button>
        <button
          className={`overview-mode-btn ${mode === 'characters' ? 'active' : ''}`}
          onClick={() => switchMode('characters')}
          title={characters.length === 0 ? 'No characters logged in' : undefined}
        >
          Characters
          {characters.length > 0 && (
            <span className="tab-count">{characters.length}</span>
          )}
        </button>
        <button
          className={`overview-mode-btn ${mode === 'theorycrafting' ? 'active' : ''}`}
          onClick={() => switchMode('theorycrafting')}
        >
          Theorycraft
        </button>
      </div>

      {mode === 'theorycrafting' && (
        <TheoryCraftingTab
          ships={ships}
          theoryChars={theoryChars}
          theoryBooster={theoryBooster}
          onUpdateChars={onSetTheoryChars}
          onUpdateBooster={onSetTheoryBooster}
          onSetTheorySession={onSetTheorySession}
        />
      )}

      {/* ── Fleet mode ─────────────────────────────────────────────────── */}
      {mode === 'fleet' && (
        <div className="overview-section">
          <div className="overview-section-label">Active Fleet</div>
          {fleets.length === 0 ? (
            <p className="empty-hint">No fleets yet — create one in the Fleets tab.</p>
          ) : (
            <select
              className="overview-fleet-select"
              value={activeFleetId ?? ''}
              onChange={(e) => onSelectFleet(e.target.value)}
            >
              {fleets.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* ── Characters mode ────────────────────────────────────────────── */}
      {mode === 'characters' && (
        <div className="overview-section">
          <div className="overview-section-label">Character Session</div>

          {characters.length === 0 ? (
            <p className="empty-hint">No characters logged in — use the Characters tab.</p>
          ) : (
            <div className="overview-char-list">
              {characters.map((c) => {
                const cid          = c.characterId;
                const shipId       = resolveCharShip(cid);
                const hasFit       = !!shipId;
                const checked      = checkedCharIds.has(cid);
                const shipProfile  = shipId ? ships.find(s => s.id === shipId) : null;
                const displayName  = shipProfile?.name ?? '';
                const charSkills   = skillsMap[cid]?.skills;
                const skillWarnings = getMissingSkillWarnings(shipProfile, charSkills);
                const compatible   = parsed ? canMineResource(shipProfile, scanType) : null;

                return (
                  <label
                    key={cid}
                    className={`overview-char-row ${!hasFit ? 'overview-char-nofit' : ''} ${checked ? 'overview-char-checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!hasFit}
                      onChange={() => toggleChar(cid)}
                      className="overview-char-check"
                    />
                    <img
                      src={c.portraitUrl}
                      alt={c.characterName}
                      className="overview-char-portrait"
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                    <span className="overview-char-info">
                      <span className="overview-char-name">{c.characterName}</span>
                      {hasFit ? (
                        <span className="overview-char-fit">
                          {displayName}
                          {/* Resource compatibility badge — only when a scan is loaded */}
                          {compatible === false && (
                            <span className="char-badge char-badge-mismatch" title={`Ship modules don't match ${scanType}`}>
                              ✕ wrong module
                            </span>
                          )}
                          {compatible === true && skillWarnings.length === 0 && (
                            <span className="char-badge char-badge-ok" title="Ship can mine this resource">
                              ✓
                            </span>
                          )}
                          {/* Missing skill warnings — always shown when skills are loaded */}
                          {skillWarnings.length > 0 && (
                            <span
                              className="char-badge char-badge-warn"
                              title={skillWarnings.join('\n')}
                            >
                              ⚠ {skillWarnings.length === 1 ? skillWarnings[0].split(' ')[1] : `${skillWarnings.length} skills`}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="overview-char-nofit-hint">no ship assigned</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}


      {/* ── Survey scan ───────────────────────────────────────────────── */}
      {mode !== 'theorycrafting' && (
      <div className="overview-section">
        <div className="overview-section-label">
          Survey Scan
          {parsed && (
            <span className="scan-summary" style={{ marginLeft: 8 }}>
              {parsed.length} {scanType} &nbsp;·&nbsp; {formatVolume(totalVol)}
              {totalScanISK > 0 && (
                <span className="scan-summary-isk"> · {formatISK(totalScanISK)}</span>
              )}
            </span>
          )}
          {(scanText || parsed) && (
            <button
              className="scan-clear-x"
              onClick={handleClear}
              title="Clear scan"
            >✕</button>
          )}
        </div>

        <textarea
          className="scan-textarea overview-scan-textarea"
          placeholder={"Paste survey scanner output here\n(Ctrl+A → Ctrl+C in Eve's scanner window)"}
          value={scanText}
          onChange={(e) => setScanText(e.target.value)}
          onPaste={(e) => {
            // Prevent browser from appending paste to existing text (which would
            // cause onChange to fire with old+new, doubling scan data in localStorage)
            e.preventDefault();
            const pasted = e.clipboardData.getData('text');
            setScanText(pasted);
            const rows = parseScan(pasted);
            if (rows.length > 0) {
              setScanError('');
              setParsed(rows);
              onParsed(rows);
            }
          }}
          rows={7}
          spellCheck={false}
        />

        {scanError && <p className="error-msg">{scanError}</p>}

        <div className="scan-actions">
          <button className="btn btn-primary" onClick={() => doParse(scanText)}>Recalculate</button>
          <button
            className="btn btn-secondary"
            onClick={handleClear}
            disabled={!scanText && !parsed}
          >Clear</button>
        </div>
      </div>
      )}

      {/* ── Ore value snapshot ──────────────────────────────────────────── */}
      {mode !== 'theorycrafting' && oreSnapshot.length > 0 && (
        <div className="overview-section ore-snapshot">
          <div className="overview-section-label">Ore Snapshot (Quick Reference)</div>

          {snapshotQuick && (
            <div className="snapshot-quick-grid">
              <div className="snapshot-quick-card">
                <span className="snapshot-quick-label">Best ISK/sec</span>
                <span className="snapshot-quick-value">
                  {snapshotQuick.bestPerSec
                    ? `${formatISK((snapshotQuick.bestPerSec.jitaISK > 0 ? snapshotQuick.bestPerSec.jitaISK : snapshotQuick.bestPerSec.scanISK) / snapshotQuick.bestPerSec.timeSeconds)}/s`
                    : '--'}
                </span>
                <span className="snapshot-quick-sub">
                  {snapshotQuick.bestPerSec ? snapshotQuick.bestPerSec.name : 'Select fleet/characters to compute'}
                </span>
              </div>

              <div className="snapshot-quick-card">
                <span className="snapshot-quick-label">Best ISK/m³</span>
                <span className="snapshot-quick-value">
                  {Math.round(snapshotQuick.bestDensity.iskPerM3).toLocaleString()} ISK/m³
                </span>
                <span className="snapshot-quick-sub">{snapshotQuick.bestDensity.name}</span>
              </div>

              <div className="snapshot-quick-card">
                <span className="snapshot-quick-label">Low-APM Anchor</span>
                <span className="snapshot-quick-value">{formatVolumeShort(snapshotQuick.lowApm.volumeM3)}</span>
                <span className="snapshot-quick-sub">
                  {snapshotQuick.lowApm.name}
                  {stats ? ` · ${formatTime(snapshotQuick.lowApm.timeSeconds)}` : ''}
                </span>
              </div>

              <div className="snapshot-quick-card">
                <span className="snapshot-quick-label">Field Totals</span>
                <span className="snapshot-quick-value">
                  {snapshotQuick.totalValue > 0 ? formatISK(snapshotQuick.totalValue) : '--'}
                </span>
                <span className="snapshot-quick-sub">
                  {snapshotQuick.totalTimeSeconds !== null
                    ? `${formatTime(snapshotQuick.totalTimeSeconds)} · Compressed ${snapshotQuick.totalCompressed > 0 ? formatISK(snapshotQuick.totalCompressed) : '--'}`
                    : `Compressed ${snapshotQuick.totalCompressed > 0 ? formatISK(snapshotQuick.totalCompressed) : '--'}`}
                </span>
              </div>
            </div>
          )}

          <p className="snapshot-deep-hint">
            Use this snapshot for quick picks while scouting. Use the Results table on the right for per-asteroid deep-dive and manual include/exclude.
          </p>

          <div className="snapshot-table-title">Type Breakdown</div>
          <table className="ore-snapshot-table">
            <thead>
              <tr>
                <SnapTh col="ore"           active={snapSort} dir={snapDir} onSort={handleSnapSort}>Ore</SnapTh>
                <SnapTh col="iskPerM3"      active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk" title="Jita sell price per m³ · falls back to in-game scan estimate">ISK/m³</SnapTh>
                <SnapTh col="timeSeconds"   active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Time</SnapTh>
                <SnapTh col="scanISK"       active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Scan</SnapTh>
                <SnapTh col="jitaISK"       active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Jita</SnapTh>
                <SnapTh col="volumeM3"      active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Vol.</SnapTh>
              </tr>
            </thead>
            <tbody>
              {sortedSnapshot.map((row) => (
                <tr key={row.name}>
                  <td className="snap-ore-name" title={row.name}>
                    <span className="snap-ore-name-text">{row.name}</span>
                  </td>
                  <td className="snap-col-isk">
                    {pricesLoading
                      ? <span className="price-loading-cell">…</span>
                      : row.iskPerM3 > 0
                        ? <span className="price-jita">{Math.round(row.iskPerM3).toLocaleString()} ISK</span>
                        : <span className="price-unknown">—</span>}
                  </td>
                  <td className="snap-col-isk">
                    {stats
                      ? <span className="snap-time">{formatTime(row.timeSeconds)}</span>
                      : <span className="price-unknown">—</span>}
                  </td>
                  <td className="snap-col-isk">
                    {row.scanISK > 0
                      ? <span className="price-scan">{formatISK(row.scanISK)}</span>
                      : <span className="price-unknown">—</span>}
                  </td>
                  <td className="snap-col-isk">
                    {pricesLoading
                      ? <span className="price-loading-cell">…</span>
                      : row.jitaISK > 0
                        ? <span className="price-jita">{formatISK(row.jitaISK)}</span>
                        : <span className="price-unknown">—</span>}
                  </td>
                  <td className="snap-col-isk">
                    <span
                      className="snap-volume"
                      title={formatVolume(row.volumeM3)}
                    >
                      {formatVolumeShort(row.volumeM3)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function SnapTh({ col, active, dir, onSort, children, className, title }: {
  col: SnapCol; active: SnapCol; dir: 'asc' | 'desc';
  onSort: (col: SnapCol) => void;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const isActive = col === active;
  return (
    <th
      className={`sortable-th ${isActive ? 'sort-active' : ''} ${className ?? ''}`}
      onClick={() => onSort(col)}
      title={title}
    >
      {children}
      <span className="sort-arrow">{isActive ? (dir === 'asc' ? ' ▲' : ' ▼') : ' ⇅'}</span>
    </th>
  );
}
