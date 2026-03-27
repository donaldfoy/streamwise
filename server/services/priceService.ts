import { getCached, setCached } from "../cache/priceCache";
import { getWatchmodePrices } from "./providers/watchmode";
import * as apple from "./providers/apple";
import * as amazon from "./providers/amazon";
import * as google from "./providers/google";
import * as vudu from "./providers/vudu";
import { tmdbFetch } from "../lib/tmdb";

export interface ProviderPriceEntry {
  provider: string;
  rent?: number;
  buy?: number;
  link?: string;
}

export interface PriceResponse {
  tmdbId: number;
  prices: ProviderPriceEntry[];
  lowestRent: { provider: string; price: number } | null;
  lowestBuy: { provider: string; price: number } | null;
  updatedAt: number;
  source?: "watchmode" | "fallback";
}

async function resolveImdbId(type: "movie" | "tv", tmdbId: number): Promise<string | null> {
  try {
    const data = await tmdbFetch(`/${type}/${tmdbId}/external_ids`);
    return data.imdb_id || null;
  } catch {
    return null;
  }
}

async function getTitleMeta(type: "movie" | "tv", tmdbId: number) {
  try {
    const details = await tmdbFetch(`/${type}/${tmdbId}`);
    const title: string = details.title || details.name || "";
    const dateStr: string = details.release_date || details.first_air_date || "";
    const year = dateStr ? new Date(dateStr).getFullYear() : undefined;
    return { title, year };
  } catch {
    return { title: "", year: undefined };
  }
}

function mergeByProvider(entries: { provider: string; type: string; price: number | null; web_url: string | null }[]): ProviderPriceEntry[] {
  const map = new Map<string, ProviderPriceEntry>();

  for (const e of entries) {
    if (e.type !== "rent" && e.type !== "buy") continue;
    if (e.price === null) continue;

    const existing = map.get(e.provider) ?? { provider: e.provider };

    if (e.type === "rent") {
      if (existing.rent === undefined || e.price < existing.rent) {
        existing.rent = e.price;
        existing.link = e.web_url ?? existing.link;
      }
    } else {
      if (existing.buy === undefined || e.price < existing.buy) {
        existing.buy = e.price;
        existing.link = e.web_url ?? existing.link;
      }
    }

    map.set(e.provider, existing);
  }

  return Array.from(map.values()).sort((a, b) => (a.rent ?? Infinity) - (b.rent ?? Infinity));
}

async function getPricesFromWatchmode(type: "movie" | "tv", tmdbId: number, imdbId?: string | null): Promise<PriceResponse | null> {
  try {
    const sources = await getWatchmodePrices(type, tmdbId, "US", imdbId);
    if (!sources.length) return null;

    const prices = mergeByProvider(sources);
    if (!prices.length) return null;

    const rentEntries = prices.filter((p) => p.rent !== undefined);
    const lowestRent = rentEntries.length > 0
      ? { provider: rentEntries[0].provider, price: rentEntries[0].rent! }
      : null;

    const lowestBuy = prices.reduce<{ provider: string; price: number } | null>((best, p) => {
      if (p.buy === undefined) return best;
      if (!best || p.buy < best.price) return { provider: p.provider, price: p.buy };
      return best;
    }, null);

    console.log(`[watchmode] ${type}/${tmdbId} → ${prices.length} providers, rent=${lowestRent?.price ?? "—"}, buy=${lowestBuy?.price ?? "—"}`);

    return { tmdbId, prices, lowestRent, lowestBuy, updatedAt: Date.now(), source: "watchmode" };
  } catch (err) {
    console.warn(`[watchmode] ${type}/${tmdbId} failed:`, (err as Error).message);
    return null;
  }
}

async function getPricesFromFallback(type: "movie" | "tv", tmdbId: number, imdbId?: string | null): Promise<PriceResponse> {
  const { title, year } = await getTitleMeta(type, tmdbId);
  const resolvedImdbId = imdbId ?? await resolveImdbId(type, tmdbId);

  const results = await Promise.allSettled([
    apple.getPrice(resolvedImdbId || "", title, year, type),
    amazon.getPrice(resolvedImdbId || "", title, year, type),
    google.getPrice(resolvedImdbId || "", title, year, type),
    vudu.getPrice(resolvedImdbId || "", title, year, type),
  ]);

  const prices: ProviderPriceEntry[] = results
    .filter((r): r is PromiseFulfilledResult<ProviderPriceEntry | null> => r.status === "fulfilled" && r.value !== null)
    .map((r) => r.value!)
    .sort((a, b) => (a.rent ?? Infinity) - (b.rent ?? Infinity));

  const rentEntries = prices.filter((p) => p.rent !== undefined);
  const lowestRent = rentEntries.length > 0
    ? { provider: rentEntries[0].provider, price: rentEntries[0].rent! }
    : null;

  const lowestBuy = prices.reduce<{ provider: string; price: number } | null>((best, p) => {
    if (p.buy === undefined) return best;
    if (!best || p.buy < best.price) return { provider: p.provider, price: p.buy };
    return best;
  }, null);

  console.log(`[fallback] ${type}/${tmdbId} → ${prices.length} providers, rent=${lowestRent?.price ?? "—"}`);

  return { tmdbId, prices, lowestRent, lowestBuy, updatedAt: Date.now(), source: "fallback" };
}

export async function getPrices(type: "movie" | "tv", tmdbId: number): Promise<PriceResponse> {
  const cached = getCached(type, tmdbId);
  if (cached) return cached;

  const imdbId = await resolveImdbId(type, tmdbId);

  const response =
    (await getPricesFromWatchmode(type, tmdbId, imdbId)) ??
    (await getPricesFromFallback(type, tmdbId, imdbId));

  setCached(type, tmdbId, response);
  return response;
}
