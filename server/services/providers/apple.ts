export interface ProviderPrice {
  provider: string;
  rent?: number;
  buy?: number;
  link?: string;
}

async function searchItunes(params: Record<string, string>): Promise<any[]> {
  try {
    const url = new URL("https://itunes.apple.com/search");
    Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    const res = await fetch(url.toString(), {
      headers: {
        "Accept": "application/json",
        "Accept-Language": "en-us",
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return json.results || [];
  } catch {
    return [];
  }
}

export async function getPrice(
  _imdbId: string,
  title: string,
  year?: number,
  mediaType?: "movie" | "tv",
): Promise<ProviderPrice | null> {
  try {
    const entity = mediaType === "tv" ? "tvSeason" : "movie";
    const media = mediaType === "tv" ? "tvShow" : "movie";
    const targetKind = mediaType === "tv" ? "tv-season" : "feature-movie";

    // Strategy 1: standard search with entity/media filters
    let results = await searchItunes({ term: title, entity, media, country: "us", limit: "10" });

    // Strategy 2: no entity filter, then filter by kind client-side
    if (results.length === 0) {
      const allResults = await searchItunes({ term: title, country: "us", limit: "25" });
      results = allResults.filter((r: any) => r.kind === targetKind);
    }

    // Strategy 3: add year to query
    if (results.length === 0 && year) {
      const allResults = await searchItunes({ term: `${title} ${year}`, country: "us", limit: "25" });
      results = allResults.filter((r: any) => r.kind === targetKind);
    }

    if (results.length === 0) return null;

    let match = results[0];
    if (year) {
      const byYear = results.find((r: any) => {
        const releaseYear = new Date(r.releaseDate || "").getFullYear();
        return Math.abs(releaseYear - year) <= 1;
      });
      if (byYear) match = byYear;
    }

    const hdRent: number | undefined = match.trackHdRentalPrice || match.trackRentalPrice || undefined;
    const hdBuy: number | undefined = match.trackHdPrice || match.trackPrice || undefined;

    if (!hdRent && !hdBuy) return null;

    return {
      provider: "Apple TV",
      rent: hdRent,
      buy: hdBuy,
      link: match.trackViewUrl || `https://tv.apple.com/search?term=${encodeURIComponent(title)}`,
    };
  } catch {
    return null;
  }
}
