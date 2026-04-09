import { useState, useEffect, useMemo, useCallback } from 'react';
import type { FleetProfile, ShipProfile, AsteroidRow, CharacterFit } from '../types';
import type { StoredAuth } from '../services/esi/types';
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
  characters:      StoredAuth[];
  charFits:        Record<number, CharacterFit[]>;
  charSelectedFit: Record<number, string>;
  // session fleet (built from chars) — lifted to parent for ResultsTable
  onSetSessionFleet: (f: FleetProfile | null) => void;
  // scan
  onParsed: (rows: AsteroidRow[]) => void;
  // market prices for ore snapshot
  marketPrices:  Record<number, number>;
  pricesLoading: boolean;
}

type Mode = 'fleet' | 'characters';

function yieldSummary(ships: ShipProfile[], shipProfileId: string): string {
  const p = ships.find((s) => s.id === shipProfileId);
  if (!p) return '';
  const parts: string[] = [];
  if (p.turretsEnabled && p.turretsPerShip > 0)
    parts.push(`${p.turretsPerShip}× ${p.yieldPerTurret.toFixed(0)} m³`);
  if (p.dronesEnabled && p.droneCount > 0)
    parts.push(`${p.droneCount} drones`);
  return parts.join(' + ');
}

export default function OverviewTab({
  fleets, ships, activeFleetId, onSelectFleet,
  characters, charFits, charSelectedFit,
  onSetSessionFleet,
  onParsed,
  marketPrices, pricesLoading,
}: Props) {
  const [mode, setMode] = useState<Mode>('fleet');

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

  function switchMode(m: Mode) {
    if (m === 'fleet') {
      setCheckedCharIds(new Set());
      onSetSessionFleet(null);
    } else {
      // auto-check all chars that have a selected fit
      const ids = characters
        .filter((c) => {
          const fId = charSelectedFit[c.characterId];
          return fId && (charFits[c.characterId] ?? []).some((f) => f.id === fId);
        })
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
        const selFitId = charSelectedFit[charId];
        const fit      = (charFits[charId] ?? []).find((f) => f.id === selFitId);
        return fit ? { shipProfileId: fit.shipProfileId, count: 1, charId } : null;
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
  const stats = displayFleet ? computeFleetStats(displayFleet, ships) : null;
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

  // ── Ore snapshot: group by type, sum ISK columns, sort by profitability ──────
  const oreSnapshot = useMemo(() => {
    if (!parsed || parsed.length === 0) return [];
    const map = new Map<string, { scanISK: number; jitaISK: number; compressedISK: number }>();
    for (const a of parsed) {
      const existing = map.get(a.oreName) ?? { scanISK: 0, jitaISK: 0, compressedISK: 0 };
      const jitaId   = getOreTypeId(a.oreName);
      const jitaUnit = jitaId ? (marketPrices[jitaId] ?? 0) : 0;
      const cId      = getCompressedTypeId(a.oreName);
      const cPrice   = cId ? (marketPrices[cId] ?? 0) : 0;
      map.set(a.oreName, {
        scanISK:       existing.scanISK + a.priceISK,
        jitaISK:       existing.jitaISK + jitaUnit * a.quantity,
        compressedISK: existing.compressedISK + Math.floor(a.quantity / COMPRESSION_RATIO) * cPrice,
      });
    }
    return [...map.entries()]
      .map(([name, vals]) => ({ name, ...vals }))
      .sort((a, b) => {
        const aVal = a.jitaISK || a.scanISK;
        const bVal = b.jitaISK || b.scanISK;
        return bVal - aVal;
      });
  }, [parsed, marketPrices]);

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
                const selFitId = charSelectedFit[c.characterId];
                const fit      = selFitId
                  ? (charFits[c.characterId] ?? []).find((f) => f.id === selFitId)
                  : null;
                const hasFit   = !!fit;
                const checked  = checkedCharIds.has(c.characterId);
                const summary  = fit ? yieldSummary(ships, fit.shipProfileId) : '';

                return (
                  <label
                    key={c.characterId}
                    className={`overview-char-row ${!hasFit ? 'overview-char-nofit' : ''} ${checked ? 'overview-char-checked' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!hasFit}
                      onChange={() => toggleChar(c.characterId)}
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
                      {fit ? (
                        <span className="overview-char-fit">
                          {ships.find(s => s.id === fit.shipProfileId)?.name ?? fit.name}
                          {summary && <span className="overview-char-yield"> · {summary}</span>}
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
                <th>Ore</th>
                <th className="snap-col-isk">Scan ISK</th>
                <th className="snap-col-isk">Jita ISK</th>
                <th className="snap-col-isk">Compressed</th>
              </tr>
            </thead>
            <tbody>
              {oreSnapshot.map((row) => (
                <tr key={row.name}>
                  <td className="snap-ore-name">{row.name}</td>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
