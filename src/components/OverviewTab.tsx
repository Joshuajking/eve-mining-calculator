import React, { useState, useEffect, useMemo, useCallback } from 'react';
import type { FleetProfile, ShipProfile, AsteroidRow, CharacterFit } from '../types';
import type { StoredAuth, StoredSkills } from '../services/esi/types';
import { computeFleetStats, formatVolume, formatTime, formatISK } from '../utils/calculations';
import { parseScan } from '../utils/parseScan';
import { getOreTypeId } from '../data/oreTypeIds';
import { getCompressedTypeId, COMPRESSION_RATIO } from '../data/compressedOreIds';

interface Props {
  // fleet mode
  fleets:        FleetProfile[];
  ships:         ShipProfile[];
  activeFleetId: string | null;
  onSelectFleet: (id: string) => void;
  // character mode
  characters:       StoredAuth[];
  charFits:         Record<number, CharacterFit[]>;
  charSelectedFit:  Record<number, string>;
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
}

type Mode = 'fleet' | 'characters';
type SnapCol = 'ore' | 'iskPerM3' | 'volumeM3' | 'timeSeconds' | 'scanISK' | 'jitaISK' | 'compressedISK';

/** Compact volume: 1,234,567 → "1.235M m³",  45,000 → "45.0k m³" */
function formatVolumeShort(m3: number): string {
  if (m3 >= 1_000_000) return (m3 / 1_000_000).toFixed(3).replace(/\.?0+$/, '') + 'M m³';
  if (m3 >= 1_000)     return (m3 / 1_000).toFixed(1) + 'k m³';
  return m3.toFixed(0) + ' m³';
}


export default function OverviewTab({
  fleets, ships, activeFleetId, onSelectFleet,
  characters, charFits, charSelectedFit, charAssignments,
  onSetSessionFleet,
  onParsed,
  marketPrices, pricesLoading, skillsMap,
  charImplants, charBoosters,
}: Props) {
  const [mode, setMode] = useState<Mode>('fleet');
  const [snapSort, setSnapSort] = useState<SnapCol>('iskPerM3');
  const [snapDir,  setSnapDir]  = useState<'asc' | 'desc'>('desc');

  function handleSnapSort(col: SnapCol) {
    if (snapSort === col) setSnapDir((d) => d === 'asc' ? 'desc' : 'asc');
    else { setSnapSort(col); setSnapDir(col === 'ore' ? 'asc' : 'desc'); }
  }

  // ── Scan state (scanText persisted across refreshes) ───────────────────────
  const [scanText,  setScanText]  = useState(() => localStorage.getItem('emc_scan_text') ?? '');
  const [parsed,    setParsed]    = useState<AsteroidRow[] | null>(() => {
    const saved = localStorage.getItem('emc_scan_text');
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

  // Returns the effective ShipProfile ID for a character:
  // tries charFits (selected or first) then falls back to charAssignments
  function resolveCharShip(charId: number): string | null {
    const fits  = charFits[charId] ?? (charFits as any)[String(charId)] ?? [];
    const selId = charSelectedFit[charId] ?? (charSelectedFit as any)[String(charId)];
    const fit   = (selId ? fits.find((f: CharacterFit) => f.id === selId) : null) ?? fits[0] ?? null;
    if (fit) return fit.shipProfileId;
    return charAssignments[charId] ?? (charAssignments as any)[String(charId)] ?? null;
  }

  function switchMode(m: Mode) {
    if (m === 'fleet') {
      setCheckedCharIds(new Set());
      onSetSessionFleet(null);
    } else {
      // auto-check all chars that have a selected fit or ship assignment
      const ids = characters
        .filter((c) => !!resolveCharShip(c.characterId))
        .map((c) => c.characterId);
      setCheckedCharIds(new Set(ids));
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
        const fits     = charFits[charId] ?? (charFits as any)[String(charId)] ?? [];
        const selFitId = charSelectedFit[charId] ?? (charSelectedFit as any)[String(charId)];
        const fit      = (selFitId ? fits.find((f: CharacterFit) => f.id === selFitId) : null) ?? fits[0] ?? null;
        if (fit) return { shipProfileId: fit.shipProfileId, count: 1, charId };
        const assigned = charAssignments[charId] ?? (charAssignments as any)[String(charId)];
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
  }, [mode, checkedCharIds, charSelectedFit, charFits]);

  // Lift session fleet up whenever it changes
  useEffect(() => {
    onSetSessionFleet(ephemeralFleet);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ephemeralFleet]);

  // Also clear on unmount
  useEffect(() => () => { onSetSessionFleet(null); }, []); // eslint-disable-line

  // Persist scan text to localStorage whenever it changes
  useEffect(() => {
    if (scanText) localStorage.setItem('emc_scan_text', scanText);
    else localStorage.removeItem('emc_scan_text');
  }, [scanText]);

  // On first mount, push any restored parsed rows up to the parent (ResultsTable)
  const onParsedRef = useCallback(onParsed, []); // eslint-disable-line
  useEffect(() => {
    if (parsed && parsed.length > 0) onParsedRef(parsed);
  }, []); // eslint-disable-line

  // ── Stats for display ───────────────────────────────────────────────────────
  const activeFleet = fleets.find((f) => f.id === activeFleetId) ?? null;
  const displayFleet = mode === 'fleet' ? activeFleet : ephemeralFleet;
  const stats = displayFleet ? computeFleetStats(displayFleet, ships, skillsMap, charImplants, charBoosters) : null;
  const shipCount = displayFleet?.entries.reduce((s, e) => s + e.count, 0) ?? 0;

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
    localStorage.removeItem('emc_scan_text');
    onParsed([]);
  }

  const totalVol      = parsed?.reduce((s, r) => s + r.volumeM3,  0) ?? 0;
  // Total ISK from the EVE scanner's own price column (in-game estimated value)
  const totalScanISK  = parsed?.reduce((s, r) => s + r.priceISK, 0) ?? 0;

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
      </div>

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
                const cid         = c.characterId;
                const shipId      = resolveCharShip(cid);
                const hasFit      = !!shipId;
                const checked     = checkedCharIds.has(cid);
                const shipProfile = shipId ? ships.find(s => s.id === shipId) : null;
                const displayName = shipProfile?.name ?? '';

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
                        </span>
                      ) : (
                        <span className="overview-char-nofit-hint">no fit selected</span>
                      )}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── Fleet stats chips (shown in both modes) ─────────────────────── */}
      {stats && shipCount > 0 && (
        <div className="overview-stat-row">
          <div className="overview-stat-chip">
            <span className="stat-label">Ships</span>
            <span className="stat-value">{shipCount}</span>
          </div>
          <div className="overview-stat-chip">
            <span className="stat-label">Yield / min</span>
            <span className="stat-value">{formatVolume(stats.fleetYieldPerSec * 60)}</span>
          </div>
          <div className="overview-stat-chip">
            <span className="stat-label">Depletion / min</span>
            <span className="stat-value">{formatVolume(stats.fleetDepletionPerSec * 60)}</span>
          </div>
          {stats.cargoFullTimeSec > 0 && (
            <div className="overview-stat-chip">
              <span className="stat-label">Cargo full</span>
              <span className="stat-value">{formatTime(stats.cargoFullTimeSec)}</span>
            </div>
          )}
          {stats.boosted && <span className="boost-badge">⚡ Boosted</span>}
        </div>
      )}

      {/* ── Survey scan ───────────────────────────────────────────────── */}
      <div className="overview-section">
        <div className="overview-section-label">
          Survey Scan
          {parsed && (
            <span className="scan-summary" style={{ marginLeft: 8 }}>
              {parsed.length} asteroids &nbsp;·&nbsp; {formatVolume(totalVol)}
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

      {/* ── Ore value snapshot ──────────────────────────────────────────── */}
      {oreSnapshot.length > 0 && (
        <div className="overview-section ore-snapshot">
          <div className="overview-section-label">Ore Value Snapshot</div>
          <table className="ore-snapshot-table">
            <thead>
              <tr>
                <SnapTh col="ore"           active={snapSort} dir={snapDir} onSort={handleSnapSort}>Ore</SnapTh>
                <SnapTh col="iskPerM3"      active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk" title="Jita sell price per m³ · falls back to in-game scan estimate">ISK/m³</SnapTh>
                <SnapTh col="timeSeconds"   active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Time</SnapTh>
                <SnapTh col="scanISK"       active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Scan</SnapTh>
                <SnapTh col="jitaISK"       active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Jita</SnapTh>
                <SnapTh col="compressedISK" active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Comp.</SnapTh>
                <SnapTh col="volumeM3"      active={snapSort} dir={snapDir} onSort={handleSnapSort} className="snap-col-isk">Vol.</SnapTh>
              </tr>
            </thead>
            <tbody>
              {sortedSnapshot.map((row) => (
                <tr key={row.name}>
                  <td className="snap-ore-name">{row.name}</td>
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
                    {pricesLoading
                      ? <span className="price-loading-cell">…</span>
                      : row.compressedISK > 0
                        ? <span className="price-jita">{formatISK(row.compressedISK)}</span>
                        : <span className="price-unknown">?</span>}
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
