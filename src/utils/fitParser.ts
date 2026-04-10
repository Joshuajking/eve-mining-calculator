import { lookupModule } from '../data/miningModules';
import type { ModuleStats } from '../data/miningModules';

export interface ParsedModule {
  name:     string;
  quantity: number;
  stats:    ModuleStats | null;  // null = not a recognized mining module
  charge:   string;              // loaded crystal/charge name, e.g. "Bistot Mining Crystal II"
}

export interface ParsedFit {
  shipType: string;
  fitName:  string;
  turrets:  ParsedModule[];   // recognized mining turrets/lasers/strip miners
  drones:   ParsedModule[];   // recognized mining drones
  unknown:  string[];         // lines we couldn't categorize as mining gear
}

/**
 * Parses Eve Online EFT format clipboard text.
 *
 * Format:
 *   [Ship Type, Fit Name]
 *   <blank line separates slot groups>
 *   Module Name
 *   Module Name, Charge Name   ← charge/crystal after comma
 *   Drone Name x5              ← quantity suffix
 */
export function parseEFT(text: string): ParsedFit {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => !l.startsWith('[empty') && !l.startsWith('[Empty'));

  let shipType = '';
  let fitName  = '';
  const turrets: ParsedModule[] = [];
  const drones:  ParsedModule[] = [];
  const unknown: string[]       = [];

  // First non-empty line: [Ship Type, Fit Name]
  const headerLine = lines.find((l) => l.startsWith('['));
  if (headerLine) {
    const inner = headerLine.replace(/^\[/, '').replace(/\]$/, '');
    const commaIdx = inner.indexOf(',');
    if (commaIdx !== -1) {
      shipType = inner.slice(0, commaIdx).trim();
      fitName  = inner.slice(commaIdx + 1).trim();
    } else {
      shipType = inner.trim();
    }
  }

  // Process remaining lines
  for (const raw of lines) {
    if (!raw || raw.startsWith('[')) continue;

    // Parse quantity suffix: "Drone Name x5" → name="Drone Name", qty=5
    const qtyMatch = raw.match(/^(.+?)\s+x(\d+)\s*$/i);
    const withoutQty = qtyMatch ? qtyMatch[1] : raw;
    const qty        = qtyMatch ? parseInt(qtyMatch[2]) : 1;

    // Split module name from charge: "Modulated Strip Miner II, Bistot Mining Crystal II"
    const commaIdx = withoutQty.indexOf(',');
    const name     = (commaIdx !== -1 ? withoutQty.slice(0, commaIdx) : withoutQty).trim();
    const charge   = (commaIdx !== -1 ? withoutQty.slice(commaIdx + 1) : '').trim();

    if (!name) continue;

    const stats = lookupModule(name);
    if (!stats) {
      unknown.push(raw);
      continue;
    }

    const parsed: ParsedModule = { name, quantity: qty, stats, charge };
    if (stats.isDrone) {
      const existing = drones.find((d) => d.name.toLowerCase() === name.toLowerCase());
      if (existing) existing.quantity += qty;
      else drones.push(parsed);
    } else {
      const existing = turrets.find((t) => t.name.toLowerCase() === name.toLowerCase());
      if (existing) existing.quantity += qty;
      else turrets.push(parsed);
    }
  }

  return { shipType, fitName, turrets, drones, unknown };
}
