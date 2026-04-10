import { useState } from 'react';
import type { AsteroidRow } from '../types';
import { parseScan, detectScanType } from '../utils/parseScan';
import { formatVolume } from '../utils/calculations';

interface Props {
  onParsed: (rows: AsteroidRow[]) => void;
}

export default function ScanInput({ onParsed }: Props) {
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<AsteroidRow[] | null>(null);
  const [error, setError] = useState('');

  function handleParse() {
    if (!text.trim()) {
      setError('Paste your survey scanner data first.');
      return;
    }
    const rows = parseScan(text);
    if (rows.length === 0) {
      setError('No asteroids found. Make sure you copied the survey scanner output.');
      setParsed(null);
      return;
    }
    setError('');
    setParsed(rows);
    onParsed(rows);
  }

  function handleClear() {
    setText('');
    setParsed(null);
    setError('');
    onParsed([]);
  }

  const totalVol   = parsed?.reduce((s, r) => s + r.volumeM3, 0) ?? 0;
  const resourceLabel = parsed ? detectScanType(parsed) : 'asteroids';

  return (
    <section className="panel scan-panel">
      <div className="panel-header">
        <h2>Survey Scan</h2>
        {parsed && (
          <span className="scan-summary">
            {parsed.length} {resourceLabel} &nbsp;·&nbsp; {formatVolume(totalVol)} total
          </span>
        )}
      </div>

      <textarea
        className="scan-textarea"
        placeholder={"Paste survey scanner result here (ore, ice, moon ore)…\n\nFor gas clouds, type one line per cloud:\n  Fullerite-C60  50000\n  Mykoserocin    12000"}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onPaste={(e) => {
          // Auto-parse on paste
          const pasted = e.clipboardData.getData('text');
          setText(pasted);
          setTimeout(() => {
            const rows = parseScan(pasted);
            if (rows.length > 0) {
              setError('');
              setParsed(rows);
              onParsed(rows);
            }
          }, 0);
        }}
        rows={8}
        spellCheck={false}
      />

      {error && <p className="error-msg">{error}</p>}

      <div className="scan-actions">
        <button className="btn btn-primary" onClick={handleParse}>Parse Scan</button>
        {parsed && (
          <button className="btn btn-secondary" onClick={handleClear}>Clear</button>
        )}
      </div>
    </section>
  );
}
