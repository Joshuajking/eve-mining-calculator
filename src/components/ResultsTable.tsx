import type { AsteroidRow, FleetProfile, ShipProfile } from '../types';
import { computeFleetStats, computeMiningResults, formatTime, formatVolume } from '../utils/calculations';

interface Props {
  asteroids: AsteroidRow[];
  fleet: FleetProfile | null;
  shipProfiles: ShipProfile[];
}

export default function ResultsTable({ asteroids, fleet, shipProfiles }: Props) {
  if (!fleet) {
    return (
      <section className="panel results-panel">
        <h2>Results</h2>
        <p className="empty-hint">Select or create a fleet to see mining times.</p>
      </section>
    );
  }

  if (asteroids.length === 0) {
    return (
      <section className="panel results-panel">
        <h2>Results</h2>
        <p className="empty-hint">Paste a survey scan to see results.</p>
      </section>
    );
  }

  const stats = computeFleetStats(fleet, shipProfiles);
  const results = computeMiningResults(asteroids, fleet, shipProfiles);
  const totalVolume = asteroids.reduce((s, a) => s + a.volumeM3, 0);
  const totalTimeSec = results.reduce((s, r) => s + r.timeSeconds, 0);

  return (
    <section className="panel results-panel">
      <div className="panel-header">
        <h2>Results</h2>
        <span className="results-fleet-label">
          Fleet: <strong>{fleet.name}</strong>
          {stats.boosted && <span className="boost-badge">⚡ Boosted</span>}
        </span>
      </div>

      {/* Fleet stats bar */}
      <div className="fleet-stats-bar">
        <StatChip label="Fleet yield/sec" value={`${stats.fleetYieldPerSec.toFixed(1)} m³/s`} />
        <StatChip label="Fleet yield/min" value={`${Math.round(stats.fleetYieldPerSec * 60).toLocaleString()} m³`} />
        <StatChip label="Cargo full (fastest)" value={formatTime(stats.cargoFullTimeSec)} />
        <StatChip label="Total field time" value={formatTime(totalTimeSec)} highlight />
      </div>

      {/* Per-group breakdown */}
      {stats.groupStats.length > 1 && (
        <div className="group-chips">
          {stats.groupStats.map((g) => (
            <div key={g.shipProfileId} className="group-chip">
              <span className="group-chip-name">{g.count}× {g.shipName}</span>
              <span className="group-chip-yield">{g.yieldPerSec.toFixed(1)} m³/s</span>
            </div>
          ))}
        </div>
      )}

      {/* Results table */}
      <div className="table-wrap">
        <table className="results-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Ore Type</th>
              <th>Volume</th>
              <th>Time to Mine</th>
              <th>% of Field</th>
            </tr>
          </thead>
          <tbody>
            {results.map((r, i) => (
              <tr key={r.asteroid.id}>
                <td className="col-num">{i + 1}</td>
                <td className="col-ore">{r.asteroid.oreName}</td>
                <td className="col-vol">{formatVolume(r.asteroid.volumeM3)}</td>
                <td className="col-time">{formatTime(r.timeSeconds)}</td>
                <td className="col-pct">
                  <div className="pct-bar-wrap">
                    <div className="pct-bar" style={{ width: `${r.percentOfField.toFixed(1)}%` }} />
                    <span>{r.percentOfField.toFixed(1)}%</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="total-row">
              <td></td>
              <td>TOTAL ({asteroids.length} asteroids)</td>
              <td>{formatVolume(totalVolume)}</td>
              <td className="total-time">{formatTime(totalTimeSec)}</td>
              <td>100%</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function StatChip({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`stat-chip ${highlight ? 'stat-chip-highlight' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}
