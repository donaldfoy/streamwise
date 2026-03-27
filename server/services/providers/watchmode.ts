const BASE = "https://api.watchmode.com/v1";

export interface WatchmodeSource {
  source_id: number;
  name: string;
  type: "sub" | "rent" | "buy" | "free" | "tve";
  region: string;
  web_url: string | null;
  ios_url: string | null;
  android_url: string | null;
  format: string | null;
  price: number | null;
  seasons: number | null;
  episodes: number | null;
}

export interface WatchmodePriceResult {
  provider: string;
  type: "rent" | "buy" | "sub" | "free";
  price: number | null;
  format: string | null;
  web_url: string | null;
}

const PROVIDER_NAME_MAP: Record<string, string> = {
  AppleTV: "Apple TV",
  "Apple TV": "Apple TV",
  "Apple TV+": "Apple TV+",
  "Amazon Video": "Amazon",
  "Amazon Prime Video": "Amazon",
  "Amazon Prime": "Amazon",
  "Google Play Movies": "Google Play",
  "Google Play": "Google Play",
  "YouTube Premium": "Google Play",
  VUDU: "Vudu",
  Vudu: "Vudu",
  "Fandango At Home": "Vudu",
  "Microsoft Store": "Microsoft",
  "Microsoft Movies & TV": "Microsoft",
  "Spectrum On Demand": "Spectrum",
  "DirecTV Stream": "DirecTV",
  "Redbox": "Redbox",
};

function normalizeName(name: string): string {
  return PROVIDER_NAME_MAP[name] ?? name;
}

async function resolveWatchmodeId(
  type: "movie" | "tv",
  tmdbId: number,
  apiKey: string,
): Promise<string | null> {
  const field = type === "movie" ? "tmdb_movie_id" : "tmdb_tv_id";
  const url = `${BASE}/search/?apiKey=${apiKey}&search_field=${field}&search_value=${tmdbId}`;
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "StreamWise/1.6.8" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const json = await res.json() as { title_results?: { id: number }[] };
    const first = json.title_results?.[0];
    return first ? String(first.id) : null;
  } catch {
    return null;
  }
}

export async function getWatchmodeSources(
  type: "movie" | "tv",
  tmdbId: number,
  region = "US",
  imdbId?: string | null,
): Promise<WatchmodeSource[]> {
  const apiKey = process.env.WATCHMODE_API_KEY;
  if (!apiKey) {
    console.warn("[watchmode] WATCHMODE_API_KEY not set, skipping");
    return [];
  }

  let titleId: string | null = null;

  if (imdbId) {
    titleId = `imdb:${imdbId}`;
  } else {
    titleId = await resolveWatchmodeId(type, tmdbId, apiKey);
  }

  if (!titleId) {
    console.warn(`[watchmode] could not resolve title ID for ${type}/${tmdbId}`);
    return [];
  }

  const url = `${BASE}/title/${titleId}/sources/?apiKey=${apiKey}&regions=${region}`;

  const res = await fetch(url, {
    headers: { "User-Agent": "StreamWise/1.6.8" },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    if (res.status === 404) return [];
    const text = await res.text().catch(() => "");
    throw new Error(`Watchmode ${res.status}: ${text.slice(0, 200)}`);
  }

  return res.json() as Promise<WatchmodeSource[]>;
}

export async function getWatchmodePrices(
  type: "movie" | "tv",
  tmdbId: number,
  region = "US",
  imdbId?: string | null,
): Promise<WatchmodePriceResult[]> {
  const sources = await getWatchmodeSources(type, tmdbId, region, imdbId);

  const seen = new Set<string>();
  const results: WatchmodePriceResult[] = [];

  for (const s of sources) {
    if (!["rent", "buy", "sub", "free"].includes(s.type)) continue;

    const name = normalizeName(s.name);
    const key = `${name}:${s.type}:${s.format ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      provider: name,
      type: s.type as WatchmodePriceResult["type"],
      price: s.price,
      format: s.format,
      web_url: s.web_url,
    });
  }

  return results;
}
