import type { AsteroidRow } from '../types';

let idCounter = 0;
function nextId(): string {
  return `ast-${Date.now()}-${idCounter++}`;
}

/**
 * Parses Eve Online survey scanner output (tab-separated).
 * Expected columns: Ore Name | Quantity | Volume (m³) | Price (ISK) | Distance (km)
 * Example: "Bistot\t2,242\t35,872 m3\t3,790,000.00 ISK\t56 km"
 */
export function parseScan(raw: string): AsteroidRow[] {
  const rows: AsteroidRow[] = [];

  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    const cols = line.split('\t');
    if (cols.length < 3) continue;

    const oreName = cols[0].trim();
    if (!oreName) continue;

    const quantity = parseNumber(cols[1]);
    const volumeM3 = parseNumber(cols[2]);  // "35,872 m3" → 35872
    const priceISK = cols.length >= 4 ? parseNumber(cols[3]) : 0;
    const distanceKm = cols.length >= 5 ? parseNumber(cols[4]) : 0;

    if (isNaN(volumeM3) || volumeM3 <= 0) continue;

    rows.push({
      id: nextId(),
      oreName,
      quantity,
      volumeM3,
      priceISK,
      distanceKm,
    });
  }

  return rows;
}

function parseNumber(raw: string): number {
  // Strip everything except digits and decimal point
  return parseFloat(raw.replace(/[^0-9.]/g, '')) || 0;
}
