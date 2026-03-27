import type { ProviderPrice } from "./apple";

export async function getPrice(
  _imdbId: string,
  _title: string,
  _year?: number,
  _mediaType?: "movie" | "tv",
): Promise<ProviderPrice | null> {
  return null;
}
