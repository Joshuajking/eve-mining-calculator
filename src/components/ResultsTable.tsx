import type { AsteroidRow, FleetProfile, MiningResult } from '../types';
import { computeFleetStats, computeMiningResults, formatTime, formatVolume } from '../utils/calculations';

interface Props {
  asteroids: AsteroidRow[];
  profile: FleetProfile | null;
}

export default function ResultsTable({ asteroids, profile }: Props) {
  if (!profile) {
    return (
      <section className="panel results-panel">
        <h2>Results</h2>
        <p className="empty-hint">Select or create a fleet profile to see mining times.</p>
      </section>
    );
  }

  if (asteroids.length === 0) {
    return (
      <section className="panel results-panel">
        <h2>Results</h2>
        <p className="empty-hint">Paste a survey scan above to see results.</p>
      </section>
    );
  }

  const results: MiningResult[] = computeMiningResults(asteroids, profile);
  const stats = computeFleetStats(profile);
  const totalVolume = asteroids.reduce((s, a) => s + a.volumeM3, 0);
  const totalTimeSec = results.reduce((s, r) => s + r.timeSeconds, 0);

  return (
    <section className="panel results-panel">
      <div className="panel-header">
        <h2>Results</h2>
        <span className="results-fleet-label">Fleet: <strong>{profile.name}</strong></span>
      </div>

      <div className="fleet-stats-bar">
        <StatChip label="Fleet yield/sec" value={`${stats.fleetYieldPerSec.toFixed(1)} m³/s`} />
        <StatChip label="Fleet yield/cycle" value={`${Math.round(stats.fleetYieldPerCycle).toLocaleString()} m³`} />
        <StatChip label="Cargo full (per ship)" value={formatTime(stats.cargoFullTimeSec)} />
        <StatChip label="Ships" value={`${profile.numShips}× ${profile.shipType || 'Ship'}`} />
      </div>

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
                    <div
                      className="pct-bar"
                      style={{ width: `${r.percentOfField.toFixed(1)}%` }}
                    />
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

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat-chip">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}
