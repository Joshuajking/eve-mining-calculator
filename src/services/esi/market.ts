/**
 * Jita market price fetching via Fuzzwork aggregates API.
 * https://market.fuzzwork.co.uk/aggregates/?station=60003760&types=1230,1228,...
 *
 * Returns sell.min (lowest Jita sell order = Jita sell price) per type ID.
 * Results are cached in the persistent browser store for CACHE_TTL_MS.
 */

const FUZZWORK_BASE = 'https://market.fuzzwork.co.uk/aggregates/';
const JITA_STATION  = '60003760';           // Jita IV - Moon 4 - Caldari Navy Assembly Plant
const CACHE_KEY     = 'emc_market_prices';
import { browserStore } from '../persistence/browserStore';
const CACHE_TTL_MS  = 60 * 60 * 1000;       // 1 hour

// The API returns strings for non-zero values and the number 0 for empty markets.
type FuzzNum = string | number;

interface FuzzworkEntry {
  buy:  { max: FuzzNum; [k: string]: FuzzNum };
  sell: { min: FuzzNum; [k: string]: FuzzNum };
}

interface PriceCache {
  prices:    Record<number, number>;  // typeId → buy.max ISK
  fetchedAt: number;
}

// ── Cache helpers ─────────────────────────────────────────────────────────────

function loadCache(): PriceCache {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return { prices: {}, fetchedAt: 0 };
    const cached = JSON.parse(raw) as PriceCache;
    if (Date.now() - cached.fetchedAt > CACHE_TTL_MS) return { prices: {}, fetchedAt: 0 };
    return cached;
  } catch {
    return { prices: {}, fetchedAt: 0 };
  }
}

function saveCache(prices: Record<number, number>) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ prices, fetchedAt: Date.now() } satisfies PriceCache));
  } catch { /* quota exceeded or private browsing — silently ignore */ }
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Fetch Jita sell prices (sell.min) for the given type IDs.
 * sell.min = lowest active sell order at Jita IV-4.
 * Already-cached IDs are served from cache; uncached IDs are batched into one request.
 *
 * @returns Record<typeId, buyMaxISK>
 */
export async function fetchJitaPrices(typeIds: number[]): Promise<Record<number, number>> {
  if (typeIds.length === 0) return {};

  const cache   = loadCache();
  const missing = typeIds.filter((id) => !(id in cache.prices));

  if (missing.length === 0) return cache.prices;

  const url  = `${FUZZWORK_BASE}?station=${JITA_STATION}&types=${missing.join(',')}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Fuzzwork API ${resp.status}`);

  const data = await resp.json() as Record<string, FuzzworkEntry>;

  const updated = { ...cache.prices };
  for (const [typeIdStr, entry] of Object.entries(data)) {
    const typeId  = Number(typeIdStr);
    const sellMin = parseFloat(String(entry.sell.min)) || 0;
    updated[typeId] = sellMin;
  }

  saveCache(updated);
  return updated;
}

/** Clear the cached prices (e.g. force-refresh) */
export function clearPriceCache() {
  localStorage.removeItem(CACHE_KEY);
}

/**
 * Remove zero-price entries for the given type IDs from cache without
 * resetting fetchedAt, so fetchJitaPrices will re-fetch only those IDs
 * while the 1-hour TTL for good prices keeps running.
 */
export function purgeMissingFromCache(typeIds: number[]): void {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return;
    const cached = JSON.parse(raw) as PriceCache;
    let changed = false;
    for (const id of typeIds) {
      if (cached.prices[id] === 0) {
        delete cached.prices[id];
        changed = true;
      }
    }
    if (changed) localStorage.setItem(CACHE_KEY, JSON.stringify(cached));
  } catch { /* ignore */ }
}
