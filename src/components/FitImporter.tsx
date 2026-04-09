import { useState } from 'react';
import type { ShipProfile } from '../types';
import type { StoredSkills } from '../services/esi/types';
import { parseEFT } from '../utils/fitParser';
import { yieldFromFit, applyFitToProfile } from '../utils/yieldFromFit';
import type { FitYieldPreview } from '../utils/yieldFromFit';
import type { ParsedFit } from '../utils/fitParser';

interface Props {
  skills?: StoredSkills | null;
  currentForm: Omit<ShipProfile, 'id'>;
  onApply: (updated: Omit<ShipProfile, 'id'>) => void;
  onClose: () => void;
}

export default function FitImporter({ skills, currentForm, onApply, onClose }: Props) {
  const [text, setText]       = useState('');
  const [parsed, setParsed]   = useState<ParsedFit | null>(null);
  const [preview, setPreview] = useState<FitYieldPreview | null>(null);
  const [error, setError]     = useState('');

  function handleParse() {
    if (!text.trim()) { setError('Paste your EFT fit first.'); return; }
    const fit = parseEFT(text);
    if (!fit.shipType) { setError('Could not read ship type. Make sure the first line is [Ship, Fit Name].'); return; }
    if (fit.turrets.length === 0 && fit.drones.length === 0) {
      setError('No recognized mining modules found. Check that your fit includes mining lasers, strip miners, or mining drones.');
      return;
    }
    const prev = yieldFromFit(fit, skills?.skills ?? {});
    setParsed(fit);
    setPreview(prev);
    setError('');
  }

  function handleApply() {
    if (!preview) return;
    onApply(applyFitToProfile(preview, currentForm));
    onClose();
  }

  const pct = (mult: number) => `+${((mult - 1) * 100).toFixed(1)}%`;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Import from EFT Fit</h2>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {!preview ? (
          <>
            <p className="modal-hint">
              In Eve's fitting window, press <kbd>Ctrl+A</kbd> then <kbd>Ctrl+C</kbd> to copy the fit, then paste it below.
            </p>
            <textarea
              className="scan-textarea"
              rows={10}
              placeholder={`[Hulk, My Mining Hulk]\n\nModulated Strip Miner II, Bistot Mining Crystal II\nModulated Strip Miner II, Bistot Mining Crystal II\n\nMining Laser Upgrade II\nMining Laser Upgrade II\nMining Laser Upgrade II\n\nMining Drone II x5`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              spellCheck={false}
            />
            {error && <p className="error-msg">{error}</p>}
            <div className="modal-actions">
              <button className="btn btn-primary" onClick={handleParse}>Parse Fit</button>
              <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <div className="fit-preview">
              <div className="fit-preview-header">
                <span className="fit-ship">{parsed?.shipType}</span>
                {parsed?.fitName && <span className="fit-name">"{parsed.fitName}"</span>}
              </div>

              {/* Skill bonuses */}
              {!skills
                ? <p className="modal-hint" style={{ marginBottom: 8 }}>No ESI character linked — using base module stats (no skill bonuses).</p>
                : (
                  <div className="fit-skills">
                    <div className="fit-skill-group">
                      <span className="fit-skill-label">Turret skills</span>
                      <span className="fit-skill-value">
                        Mining {preview.miningLevel} · Astrogeology {preview.astroLevel}
                        &nbsp;→ <strong>{pct(preview.turretSkillMult)}</strong>
                      </span>
                    </div>
                    {preview.dronesEnabled && (
                      <div className="fit-skill-group">
                        <span className="fit-skill-label">Drone skills</span>
                        <span className="fit-skill-value">
                          Drone Interfacing {preview.droneInterfLevel} · Mining Drone Op {preview.droneMiningLevel}
                          &nbsp;→ <strong>{pct(preview.droneSkillMult)}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )
              }

              {/* Turrets */}
              {preview.turretsEnabled && (
                <div className="fit-section">
                  <div className="fit-section-label">Turrets / Strip Miners</div>
                  {parsed?.turrets.map((t, i) => (
                    <div key={i} className="fit-module-row">
                      <span className="fit-module-name">{t.quantity}× {t.name}</span>
                      <span className="fit-module-stat">
                        {t.stats?.baseYield} m³ base → <strong>{preview.yieldPerTurret} m³</strong>/cycle
                      </span>
                    </div>
                  ))}
                  <div className="fit-module-row fit-cycle-row">
                    <span>Cycle time</span>
                    <span>{preview.turretCycle}s</span>
                  </div>
                </div>
              )}

              {/* Drones */}
              {preview.dronesEnabled && (
                <div className="fit-section">
                  <div className="fit-section-label">Mining Drones</div>
                  {parsed?.drones.map((d, i) => (
                    <div key={i} className="fit-module-row">
                      <span className="fit-module-name">{d.quantity}× {d.name}</span>
                      <span className="fit-module-stat">
                        {d.stats?.baseYield} m³ base → <strong>{preview.yieldPerDrone} m³</strong>/cycle
                      </span>
                    </div>
                  ))}
                  <div className="fit-module-row fit-cycle-row">
                    <span>Cycle time</span>
                    <span>{preview.droneCycle}s</span>
                  </div>
                </div>
              )}

              {/* Unrecognized */}
              {(parsed?.unknown.length ?? 0) > 0 && (
                <p className="fit-unknown">
                  {parsed!.unknown.length} non-mining module(s) ignored.
                </p>
              )}

              <p className="modal-hint" style={{ marginTop: 8 }}>
                ⚠️ Ship hull bonuses are not included — adjust yield manually after applying.
              </p>
            </div>

            <div className="modal-actions">
              <button className="btn btn-primary" onClick={handleApply}>Apply to Profile</button>
              <button className="btn btn-secondary" onClick={() => { setParsed(null); setPreview(null); }}>← Back</button>
              <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
