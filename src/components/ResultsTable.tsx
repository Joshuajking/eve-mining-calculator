import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { AsteroidRow, FleetProfile, ShipProfile } from '../types';
import type { StoredSkills } from '../services/esi/types';
import { computeFleetStats, computeMiningResults, formatTime, formatVolume, formatISK } from '../utils/calculations';
import { getOreTypeId } from '../data/oreTypeIds';
import { getCompressedTypeId, COMPRESSION_RATIO } from '../data/compressedOreIds';

interface Props {
  asteroids:     AsteroidRow[];
  fleet:         FleetProfile | null;
  shipProfiles:  ShipProfile[];
  marketPrices:  Record<number, number>;
  pricesLoading: boolean;
  skillsMap:     Record<number, StoredSkills>;
  charImplants:  Record<number, number[]>;
  charBoosters:  Record<number, number>;
}

/** Buy price per unit for a given ore row, or 0 if unknown / no orders. */
function getUnitPrice(oreName: string, marketPrices: Record<number, number>): number {
  const typeId = getOreTypeId(oreName);
  if (typeId === null) return 0;
  return marketPrices[typeId] ?? 0;
}


type SortCol = 'index' | 'ore' | 'volume' | 'time' | 'pct' | 'iskPerSec' | 'iskPerM3' | 'fieldValue';
type SortDir = 'asc' | 'desc';

export default function ResultsTable({ asteroids, fleet, shipProfiles, marketPrices, pricesLoading, skillsMap, charImplants, charBoosters }: Props) {
  const [hiddenOres, setHiddenOres] = useState<Set<string>>(new Set());
  const [excludedAsteroidIds, setExcludedAsteroidIds] = useState<Set<string>>(new Set());
  const [sortCol, setSortCol] = useState<SortCol>('index');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  function handleSort(col: SortCol) {
    if (sortCol === col) setSortDir((d) => d === 'asc' ? 'desc' : 'asc');
    else { setSortCol(col); setSortDir(col === 'ore' ? 'asc' : 'desc'); }
  }

  // Unique ore names in scan order (first occurrence)
  const oreTypes = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const a of asteroids) {
      if (!seen.has(a.oreName)) { seen.add(a.oreName); list.push(a.oreName); }
    }
    return list;
  }, [asteroids]);

  function toggleOre(name: string) {
    setHiddenOres((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  }

  const filteredAsteroids = useMemo(
    () => asteroids.filter((a) => !hiddenOres.has(a.oreName)),
    [asteroids, hiddenOres],
  );

  const selectedAsteroids = useMemo(
    () => filteredAsteroids.filter((a) => !excludedAsteroidIds.has(a.id)),
    [filteredAsteroids, excludedAsteroidIds],
  );

  const selectedCount = selectedAsteroids.length;
  const allSelected = filteredAsteroids.length > 0 && selectedCount === filteredAsteroids.length;
  const partiallySelected = selectedCount > 0 && selectedCount < filteredAsteroids.length;

  useEffect(() => {
    if (!selectAllRef.current) return;
    selectAllRef.current.indeterminate = partiallySelected;
  }, [partiallySelected]);

  function toggleAsteroid(id: string) {
    setExcludedAsteroidIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllAsteroids() {
    if (allSelected) {
      setExcludedAsteroidIds((prev) => {
        const next = new Set(prev);
        for (const a of filteredAsteroids) next.add(a.id);
        return next;
      });
    } else {
      setExcludedAsteroidIds((prev) => {
        const next = new Set(prev);
        for (const a of filteredAsteroids) next.delete(a.id);
        return next;
      });
    }
  }

  // Always build result rows — fleet adds timeSeconds, otherwise Infinity
  const results = useMemo(() => {
    if (filteredAsteroids.length === 0) return [];
    if (fleet) {
      return computeMiningResults(filteredAsteroids, fleet, shipProfiles, skillsMap, charImplants, charBoosters);
    }
    // No fleet: still compute % of field so sorting/display works
    const totalVol = filteredAsteroids.reduce((s, a) => s + a.volumeM3, 0);
    return filteredAsteroids.map((a) => ({
      asteroid: a,
      timeSeconds: Infinity,
      percentOfField: totalVol > 0 ? (a.volumeM3 / totalVol) * 100 : 0,
    }));
  }, [filteredAsteroids, fleet, shipProfiles, skillsMap, charImplants, charBoosters]);

  const selectedResults = useMemo(() => {
    if (!fleet || selectedAsteroids.length === 0) return [];
    return computeMiningResults(selectedAsteroids, fleet, shipProfiles, skillsMap, charImplants, charBoosters);
  }, [selectedAsteroids, fleet, shipProfiles, skillsMap, charImplants, charBoosters]);

  const sortedResults = useMemo(() => {
    if (results.length === 0) return results;
    const r = [...results];
    const dir = sortDir === 'asc' ? 1 : -1;
    r.sort((a, b) => {
      switch (sortCol) {
        case 'index':    return dir * (results.indexOf(a) - results.indexOf(b));
        case 'ore':      return dir * a.asteroid.oreName.localeCompare(b.asteroid.oreName);
        case 'volume':   return dir * (a.asteroid.volumeM3 - b.asteroid.volumeM3);
        case 'time':     return dir * (a.timeSeconds - b.timeSeconds);
        case 'pct':      return dir * (a.percentOfField - b.percentOfField);
        case 'iskPerSec': {
          if (!fleet) return 0;
          const aJ = getUnitPrice(a.asteroid.oreName, marketPrices) * a.asteroid.quantity;
          const bJ = getUnitPrice(b.asteroid.oreName, marketPrices) * b.asteroid.quantity;
          const aTotal = aJ > 0 ? aJ : a.asteroid.priceISK;
          const bTotal = bJ > 0 ? bJ : b.asteroid.priceISK;
          const aPerSec = Number.isFinite(a.timeSeconds) && a.timeSeconds > 0 ? aTotal / a.timeSeconds : 0;
          const bPerSec = Number.isFinite(b.timeSeconds) && b.timeSeconds > 0 ? bTotal / b.timeSeconds : 0;
          return dir * (aPerSec - bPerSec);
        }
        case 'iskPerM3': {
          const aP = getUnitPrice(a.asteroid.oreName, marketPrices) > 0
            ? (getUnitPrice(a.asteroid.oreName, marketPrices) * a.asteroid.quantity) / a.asteroid.volumeM3
            : a.asteroid.priceISK / (a.asteroid.volumeM3 || 1);
          const bP = getUnitPrice(b.asteroid.oreName, marketPrices) > 0
            ? (getUnitPrice(b.asteroid.oreName, marketPrices) * b.asteroid.quantity) / b.asteroid.volumeM3
            : b.asteroid.priceISK / (b.asteroid.volumeM3 || 1);
          return dir * (aP - bP);
        }
        case 'fieldValue': {
          const aJ = getUnitPrice(a.asteroid.oreName, marketPrices) * a.asteroid.quantity || a.asteroid.priceISK;
          const bJ = getUnitPrice(b.asteroid.oreName, marketPrices) * b.asteroid.quantity || b.asteroid.priceISK;
          return dir * (aJ - bJ);
        }
        default: return 0;
      }
    });
    return r;
  }, [results, sortCol, sortDir, marketPrices, fleet]);

  if (asteroids.length === 0) {
    return (
      <section className="panel results-panel">
        <h2>Results</h2>
        <p className="empty-hint">Paste a survey scan to see results.</p>
      </section>
    );
  }

  const stats = fleet ? computeFleetStats(fleet, shipProfiles, skillsMap, charImplants, charBoosters) : null;
  const totalVolume = selectedAsteroids.reduce((s, a) => s + a.volumeM3, 0);
  const filteredTotalVolume = filteredAsteroids.reduce((s, a) => s + a.volumeM3, 0);
  const totalTimeSec = fleet ? selectedResults.reduce((s, r) => s + r.timeSeconds, 0) : 0;

  // Jita sell prices (gold) — from Fuzzwork
  const hasJitaPrices  = asteroids.some((a) => getUnitPrice(a.oreName, marketPrices) > 0);
  // Scan prices (green) — EVE's own in-game estimate embedded in the scan text
  const hasScanPrices  = asteroids.some((a) => a.priceISK > 0);
  const showPriceCols  = pricesLoading || hasJitaPrices || hasScanPrices;

  // Jita-only total (gold) — for the stat chip
  const totalJitaISK = selectedAsteroids.reduce((s, a) => {
    const jita = getUnitPrice(a.oreName, marketPrices);
    return s + jita * a.quantity;
  }, 0);

  // Scan fallback total (green) — only rows where Jita has no price
  const totalScanISK = selectedAsteroids.reduce((s, a) => {
    const jita = getUnitPrice(a.oreName, marketPrices);
    return s + (jita === 0 ? a.priceISK : 0);
  }, 0);

  // Avg ISK/m³ across the whole field (combined prices / total volume)
  const combinedISK = totalJitaISK + totalScanISK;
  const avgIskPerM3 = totalVolume > 0 && combinedISK > 0 ? combinedISK / totalVolume : 0;

  // Compressed value totals (Jita sell only, 100:1 ratio)
  const totalCompressedISK = selectedAsteroids.reduce((s, a) => {
    const cId = getCompressedTypeId(a.oreName);
    const price = cId !== null ? (marketPrices[cId] ?? 0) : 0;
    return s + Math.floor(a.quantity / COMPRESSION_RATIO) * price;
  }, 0);

  // Per-miner ISK stats
  const totalMiners    = fleet ? fleet.entries.reduce((s, e) => s + e.count, 0) : 0;
  const fieldHours     = totalTimeSec > 0 ? totalTimeSec / 3600 : 0;
  const fieldIskPerSec = totalTimeSec > 0 && combinedISK > 0 ? combinedISK / totalTimeSec : 0;
  const iskPerMiner    = totalMiners > 0 && combinedISK > 0 ? combinedISK / totalMiners : 0;
  const iskPerMinerHr  = iskPerMiner > 0 && fieldHours > 0 ? iskPerMiner / fieldHours : 0;

  return (
    <section className="panel results-panel">
      <div className="panel-header">
        <h2>Results</h2>
        {fleet
          ? <span className="results-fleet-label">
              Fleet: <strong>{fleet.name}</strong>
              {stats?.boosted && <span className="boost-badge">⚡ Boosted</span>}
            </span>
          : <span className="results-no-fleet-hint">Select a fleet for mining times</span>
        }
      </div>
      <div className="results-metrics">
        <div className="metrics-group">
          <div className="metrics-group-title">Fleet Ops Metrics</div>
          <div className="fleet-stats-bar">
            <StatChip label="Fleet yield/sec"      value={stats ? `${stats.fleetYieldPerSec.toFixed(1)} m³/s` : '--'} />
            <StatChip label="Fleet yield/min"      value={stats ? `${Math.round(stats.fleetYieldPerSec * 60).toLocaleString()} m³` : '--'} />
            <StatChip label="Cargo full (fastest)" value={stats ? formatTime(stats.cargoFullTimeSec) : '--'} />
            {pricesLoading
              ? <StatChip label="Field ISK/sec" value="fetchingâ€¦" />
              : <StatChip label="Field ISK/sec" value={fieldIskPerSec > 0 ? `${formatISK(fieldIskPerSec)}/s` : '--'} />
            }
            {pricesLoading
              ? <StatChip label="ISK/miner/hr" value="fetching…" />
              : <StatChip
                  label={`ISK/miner/hr${totalMiners > 0 ? ` (${totalMiners})` : ''}`}
                  value={iskPerMinerHr > 0 ? formatISK(iskPerMinerHr) : '--'}
                  subValue={iskPerMiner > 0 ? `(${formatISK(iskPerMiner)})` : undefined}
                />
            }
          </div>
        </div>

        <div className="metrics-group">
          <div className="metrics-group-title">Field Value Metrics</div>
          <div className="fleet-stats-bar">
            <StatChip label="Total field time" value={fleet ? formatTime(totalTimeSec) : '--'} highlight />
            {pricesLoading
              ? <StatChip label="Field value (total)" value="fetching…" />
              : <StatChip label="Field value (total)" value={combinedISK > 0 ? formatISK(combinedISK) : '--'} gold />
            }
            {pricesLoading
              ? <StatChip label="Jita value" value="fetching…" />
              : <StatChip label="Jita value" value={totalJitaISK > 0 ? formatISK(totalJitaISK) : '--'} gold={totalJitaISK > 0} />
            }
            {pricesLoading
              ? <StatChip label="Compressed (Jita)" value="fetching…" />
              : <StatChip label="Compressed (Jita)" value={totalCompressedISK > 0 ? formatISK(totalCompressedISK) : '--'} gold />
            }
          </div>
        </div>
      </div>

      {/* Ore type filter pills */}
      {oreTypes.length > 1 && (
        <div className="ore-filter-bar">
          <button
            className={`ore-pill ${hiddenOres.size === 0 ? 'ore-pill-active' : 'ore-pill-hidden'}`}
            onClick={() => setHiddenOres(hiddenOres.size === 0 ? new Set(oreTypes) : new Set())}
          >
            All
          </button>
          {oreTypes.map((name) => (
            <button
              key={name}
              className={`ore-pill ${hiddenOres.has(name) ? 'ore-pill-hidden' : 'ore-pill-active'}`}
              onClick={() => toggleOre(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}


      {/* Results table */}
      <div className="table-wrap">
        <table className="results-table">
          <thead>
            <tr>
              <th className="col-select-header">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  className="row-select-checkbox"
                  checked={allSelected}
                  onChange={toggleAllAsteroids}
                  title={allSelected ? 'Deselect all' : 'Select all'}
                  aria-label={allSelected ? 'Deselect all visible asteroids' : 'Select all visible asteroids'}
                />
              </th>
              <SortTh col="index"     active={sortCol} dir={sortDir} onSort={handleSort}>#</SortTh>
              <SortTh col="ore"       active={sortCol} dir={sortDir} onSort={handleSort}>Ore Type</SortTh>
              <SortTh col="volume"    active={sortCol} dir={sortDir} onSort={handleSort}>Volume</SortTh>
              <SortTh col="time" active={sortCol} dir={sortDir} onSort={handleSort}>Time to Mine</SortTh>
              <SortTh col="pct"       active={sortCol} dir={sortDir} onSort={handleSort}>% of Field</SortTh>
              {showPriceCols && <SortTh col="iskPerSec"  active={sortCol} dir={sortDir} onSort={handleSort} className="col-isk-header">ISK / sec</SortTh>}
              {showPriceCols && <SortTh col="iskPerM3"   active={sortCol} dir={sortDir} onSort={handleSort} className="col-isk-header">ISK / m³</SortTh>}
              {showPriceCols && <SortTh col="fieldValue" active={sortCol} dir={sortDir} onSort={handleSort} className="col-isk-header">Field Value</SortTh>}
            </tr>
          </thead>
          <tbody>
            {sortedResults.map((r, i) => {
              const isSelected = !excludedAsteroidIds.has(r.asteroid.id);
              const jitaPrice  = getUnitPrice(r.asteroid.oreName, marketPrices);
              const scanPrice  = r.asteroid.priceISK;

              // Per-unit prices for ISK/m³ display
              const jitaPerM3  = jitaPrice > 0 && r.asteroid.volumeM3 > 0
                ? (jitaPrice * r.asteroid.quantity) / r.asteroid.volumeM3 : 0;
              const scanTotal  = scanPrice;  // priceISK is already the asteroid total from EVE
              const scanPerM3  = scanTotal > 0 && r.asteroid.volumeM3 > 0
                ? scanTotal / r.asteroid.volumeM3 : 0;
              const jitaTotal  = jitaPrice * r.asteroid.quantity;
              const baseValue  = jitaTotal > 0 ? jitaTotal : scanTotal;
              const iskPerSec  = fleet && Number.isFinite(r.timeSeconds) && r.timeSeconds > 0
                ? baseValue / r.timeSeconds
                : 0;

              return (
                <tr key={r.asteroid.id} className={isSelected ? '' : 'row-excluded'}>
                  <td className="col-select">
                    <input
                      type="checkbox"
                      className="row-select-checkbox"
                      checked={isSelected}
                      onChange={() => toggleAsteroid(r.asteroid.id)}
                      aria-label={`${isSelected ? 'Exclude' : 'Include'} ${r.asteroid.oreName}`}
                    />
                  </td>
                  <td className="col-num">{i + 1}</td>
                  <td className="col-ore">{r.asteroid.oreName}</td>
                  <td className="col-vol">{formatVolume(r.asteroid.volumeM3)}</td>
                  <td className="col-time">{fleet ? formatTime(r.timeSeconds) : <span className="price-unknown">—</span>}</td>
                  <td className="col-pct">
                    <div className="pct-bar-wrap">
                      <div className="pct-bar" style={{ width: `${r.percentOfField.toFixed(1)}%` }} />
                      <span>{r.percentOfField.toFixed(1)}%</span>
                    </div>
                  </td>
                  {showPriceCols && (
                    <td className="col-isk">
                      {pricesLoading
                        ? <span className="price-loading-cell">...</span>
                        : iskPerSec > 0
                          ? <span className={jitaTotal > 0 ? 'price-jita' : 'price-scan'}>{formatISK(iskPerSec)}/s</span>
                          : <span className="price-unknown">--</span>
                      }
                    </td>
                  )}
                  {showPriceCols && (
                    <td className="col-isk">
                      {pricesLoading
                        ? <span className="price-loading-cell">…</span>
                        : jitaPrice > 0
                          ? <span className="price-jita" title={`${jitaPrice.toLocaleString(undefined, { maximumFractionDigits: 0 })} ISK/unit · Jita sell`}>{formatISK(jitaPerM3)}/m³</span>
                          : scanPerM3 > 0
                            ? <span className="price-scan" title="In-game estimated price">{formatISK(scanPerM3)}/m³</span>
                            : <span className="price-unknown">—</span>
                      }
                    </td>
                  )}
                  {showPriceCols && (
                    <td className="col-isk col-isk-total">
                      {pricesLoading
                        ? <span className="price-loading-cell">…</span>
                        : jitaTotal > 0
                          ? <span className="price-jita">{formatISK(jitaTotal)}</span>
                          : scanTotal > 0
                            ? <span className="price-scan">{formatISK(scanTotal)}</span>
                            : <span className="price-unknown">—</span>
                      }
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="total-row">
              <td></td>
              <td></td>
              <td>TOTAL ({selectedAsteroids.length}{selectedAsteroids.length !== filteredAsteroids.length ? ` of ${filteredAsteroids.length}` : ''} asteroids)</td>
              <td>{formatVolume(totalVolume)}</td>
              <td className="total-time">{fleet ? formatTime(totalTimeSec) : <span className="price-unknown">—</span>}</td>
              <td>{filteredTotalVolume > 0 ? `${((totalVolume / filteredTotalVolume) * 100).toFixed(1)}%` : '0.0%'}</td>
              {showPriceCols && (
                <td className="col-isk total-isk">
                  {!pricesLoading && fieldIskPerSec > 0 &&
                    <span className="price-total">{formatISK(fieldIskPerSec)}/s</span>
                  }
                </td>
              )}
              {showPriceCols && (
                <td className="col-isk total-isk">
                  {!pricesLoading && avgIskPerM3 > 0 &&
                    <span className="price-total">{formatISK(avgIskPerM3)}/m³</span>
                  }
                </td>
              )}
              {showPriceCols && (
                <td className="col-isk-total total-isk">
                  {pricesLoading
                    ? <span className="price-loading-cell">…</span>
                    : (totalJitaISK + totalScanISK) > 0
                      ? <span className="price-total">{formatISK(totalJitaISK + totalScanISK)}</span>
                      : '—'
                  }
                </td>
              )}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Price source attribution */}
      <div className="price-attribution">
        {pricesLoading
          ? <span className="price-loading">⟳ Fetching Jita prices…</span>
          : <>
              {hasJitaPrices && <span className="price-source"><span className="price-jita">■</span> Jita IV-4 sell · refreshes hourly</span>}
              {hasScanPrices && <span className="price-source" style={{ marginLeft: hasJitaPrices ? 10 : 0 }}><span className="price-scan">■</span> In-game estimate (scan)</span>}
            </>
        }
      </div>
    </section>
  );
}

function SortTh({ col, active, dir, onSort, children, className }: {
  col: SortCol; active: SortCol; dir: SortDir;
  onSort: (col: SortCol) => void;
  children: React.ReactNode;
  className?: string;
}) {
  const isActive = col === active;
  return (
    <th
      className={`sortable-th ${isActive ? 'sort-active' : ''} ${className ?? ''}`}
      onClick={() => onSort(col)}
    >
      {children}
      <span className="sort-arrow">{isActive ? (dir === 'asc' ? ' ▲' : ' ▼') : ' ⇅'}</span>
    </th>
  );
}

function StatChip({ label, value, subValue, highlight, gold }: { label: string; value: string; subValue?: string; highlight?: boolean; gold?: boolean }) {
  return (
    <div className={`stat-chip ${highlight ? 'stat-chip-highlight' : ''} ${gold ? 'stat-chip-gold' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">
        {value}
        {subValue && <span className="stat-value-sub">{subValue}</span>}
      </span>
    </div>
  );
}

