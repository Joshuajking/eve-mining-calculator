import type { AsteroidRow } from '../types';

let idCounter = 0;
function nextId(): string {
  return `ast-${Date.now()}-${idCounter++}`;
}

/**
 * Parses Eve Online survey scanner output (tab-separated).
 * Standard format: Ore Name | Quantity | Volume (m³) | Price (ISK) | Distance (km)
 * Example: "Bistot\t2,242\t35,872 m3\t3,790,000.00 ISK\t56 km"
 *
 * Also accepts a 2-column shorthand for gas clouds (no survey scanner in EVE):
 * "Fullerite-C60\t50000" or "Mykoserocin 50000"
 */
export function parseScan(raw: string): AsteroidRow[] {
  const rows: AsteroidRow[] = [];

  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);

  for (const line of lines) {
    // Try tab-separated first
    let cols = line.split('\t');

    // Gas shorthand: single line like "Fullerite-C60 50000 m3" or "Mykoserocin 50000"
    // Accept if there's no tab and the line looks like "name number"
    if (cols.length === 1) {
      const spaceMatch = line.match(/^(.+?)\s+([\d,. ]+(?:\s*m3)?)\s*$/i);
      if (spaceMatch) {
        cols = [spaceMatch[1].trim(), spaceMatch[2].trim()];
      }
    }

    if (cols.length < 2) continue;

    const oreName = cols[0].trim();
    if (!oreName) continue;

    // 2-column shorthand (gas): name + volume
    if (cols.length === 2) {
      const volumeM3 = parseNumber(cols[1]);
      if (isNaN(volumeM3) || volumeM3 <= 0) continue;
      rows.push({ id: nextId(), oreName, quantity: 1, volumeM3, priceISK: 0, distanceKm: 0 });
      continue;
    }

    // Standard survey scanner format (3+ columns)
    const quantity  = parseNumber(cols[1]);
    const volumeM3  = parseNumber(cols[2]);  // "35,872 m3" → 35872
    const priceISK  = cols.length >= 4 ? parseNumber(cols[3]) : 0;
    const distanceKm = cols.length >= 5 ? parseNumber(cols[4]) : 0;

    if (isNaN(volumeM3) || volumeM3 <= 0) continue;

    rows.push({ id: nextId(), oreName, quantity, volumeM3, priceISK, distanceKm });
  }

  return rows;
}

function parseNumber(raw: string): number {
  return parseFloat(raw.replace(/[^0-9.]/g, '')) || 0;
}

/** Detect the type of resource from parsed scan rows, for UI labelling. */
export function detectScanType(rows: AsteroidRow[]): 'asteroids' | 'ice bodies' | 'gas clouds' | 'moon chunks' {
  if (!rows.length) return 'asteroids';
  const name = rows[0].oreName.toLowerCase();
  if (/icicle|glaze|glacial|glitter|gelidus|krystallos|glare crust|blue ice/.test(name)) return 'ice bodies';
  if (/fullerite|mykoserocin|cytoserocin/.test(name)) return 'gas clouds';
  if (/cobaltite|euxenite|titanite|scheelite|otavite|sperrylite|vanadinite|chromite|carnotite|zircon|pollucite|cinnabar|xenotime|ytterbite|monazite|loparite/.test(name)) return 'moon chunks';
  return 'asteroids';
}
