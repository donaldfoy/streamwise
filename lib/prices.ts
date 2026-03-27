export interface ProviderPrice {
  provider: string;
  rent?: number;
  buy?: number;
  link?: string;
}

export interface PriceResult {
  prices: ProviderPrice[];
  lowestRent: { provider: string; price: number } | null;
  lowestBuy: { provider: string; price: number } | null;
}

async function searchItunes(term: string, entity: string, media: string): Promise<any[]> {
  try {
    const url = new URL("https://itunes.apple.com/search");
    url.searchParams.set("term", term);
    url.searchParams.set("entity", entity);
    url.searchParams.set("media", media);
    url.searchParams.set("country", "us");
    url.searchParams.set("limit", "10");
    const res = await fetch(url.toString());
    if (!res.ok) return [];
    const json = await res.json();
    return json.results || [];
  } catch {
    return [];
  }
}

function cleanTitle(title: string): string {
  return title
    .replace(/[:\-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchApplePrice(title: string, year?: number, mediaType?: "movie" | "tv"): Promise<ProviderPrice | null> {
  try {
    const entity = mediaType === "tv" ? "tvSeason" : "movie";
    const media = mediaType === "tv" ? "tvShow" : "movie";

    let results = await searchItunes(title, entity, media);
    if (results.length === 0) {
      const cleaned = cleanTitle(title);
      if (cleaned !== title) {
        results = await searchItunes(cleaned, entity, media);
      }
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

    const rent: number | undefined = match.trackHdRentalPrice || match.trackRentalPrice || undefined;
    const buy: number | undefined = match.trackHdPrice || match.trackPrice || undefined;

    if (!rent && !buy) return null;

    return {
      provider: "Apple TV",
      rent,
      buy,
      link: match.trackViewUrl || `https://tv.apple.com/search?term=${encodeURIComponent(title)}`,
    };
  } catch {
    return null;
  }
}

export async function fetchPrices(title: string, year?: number, mediaType?: "movie" | "tv"): Promise<PriceResult> {
  const results = await Promise.all([
    fetchApplePrice(title, year, mediaType),
  ]);

  const prices: ProviderPrice[] = results
    .filter((r): r is ProviderPrice => r !== null)
    .sort((a, b) => (a.rent ?? Infinity) - (b.rent ?? Infinity));

  const rentEntries = prices.filter((p) => p.rent !== undefined);
  const buyEntries = prices.filter((p) => p.buy !== undefined);

  const lowestRent = rentEntries.length > 0
    ? { provider: rentEntries[0].provider, price: rentEntries[0].rent! }
    : null;

  const lowestBuy = buyEntries.reduce<{ provider: string; price: number } | null>((best, p) => {
    if (p.buy === undefined) return best;
    if (!best || p.buy < best.price) return { provider: p.provider, price: p.buy };
    return best;
  }, null);

  return { prices, lowestRent, lowestBuy };
}
