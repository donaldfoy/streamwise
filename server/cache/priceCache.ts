import type { PriceResponse } from "../services/priceService";

const TTL_MS = 12 * 60 * 60 * 1000;

const cache = new Map<string, { data: PriceResponse; expires: number }>();

export function getCached(type: string, tmdbId: number): PriceResponse | null {
  const key = `price:${type}:${tmdbId}`;
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

export function setCached(type: string, tmdbId: number, data: PriceResponse): void {
  const key = `price:${type}:${tmdbId}`;
  cache.set(key, { data, expires: Date.now() + TTL_MS });
}
