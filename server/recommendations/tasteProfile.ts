import { tmdbFetch } from "../lib/tmdb";
import type { PreferenceSignal } from "./preferenceModel";

export type TasteProfile = {
  preferredGenres: Record<string, number>;
  dislikedGenres: Record<string, number>;
  favoriteActors: Record<string, number>;
  favoriteDirectors: Record<string, number>;
  favoriteActorIds: { id: number; name: string; weight: number }[];
  favoriteDirectorIds: { id: number; name: string; weight: number }[];
  negativeActorNames: string[];
  negativeDirectorNames: string[];
  preferredDecades: Record<string, number>;
  mediaTypeBias: { movie: number; tv: number };
  blockedGenreIds: Set<number>;
};

const ANIMATION_GENRE_ID = 16;
const ANIMATION_BLOCK_THRESHOLD = 5;

export type HiddenItem = { id: number; mediaType: string; genreIds?: number[] };

export async function buildTasteProfile(
  signals: PreferenceSignal[],
  hiddenItems: HiddenItem[] = [],
): Promise<TasteProfile> {
  const blockedGenreIds = new Set<number>();

  const animationHiddenCount = hiddenItems.filter(
    (h) => h.genreIds?.includes(ANIMATION_GENRE_ID)
  ).length;
  if (animationHiddenCount > ANIMATION_BLOCK_THRESHOLD) {
    blockedGenreIds.add(ANIMATION_GENRE_ID);
    console.log(`[tasteProfile] Blocking animation: ${animationHiddenCount} skulled`);
  }

  const profile: TasteProfile = {
    preferredGenres: {},
    dislikedGenres: {},
    favoriteActors: {},
    favoriteDirectors: {},
    favoriteActorIds: [],
    favoriteDirectorIds: [],
    negativeActorNames: [],
    negativeDirectorNames: [],
    preferredDecades: {},
    mediaTypeBias: { movie: 0, tv: 0 },
    blockedGenreIds,
  };

  const positive = signals
    .filter((s) => s.finalScore > 0)
    .sort((a, b) => b.finalScore - a.finalScore)
    .slice(0, 8);

  const negative = signals.filter((s) => s.finalScore < 0).slice(0, 4);

  for (const s of signals) {
    if (s.finalScore > 0) {
      profile.mediaTypeBias[s.mediaType] += s.finalScore;
    }
  }

  const fetchMeta = async (s: PreferenceSignal) => {
    try {
      return await tmdbFetch(`/${s.mediaType}/${s.id}`, { append_to_response: "credits" });
    } catch {
      return null;
    }
  };

  const actorWeightMap = new Map<number, { id: number; name: string; weight: number }>();
  const directorWeightMap = new Map<number, { id: number; name: string; weight: number }>();

  const posMetas = await Promise.all(
    positive.map((s) => fetchMeta(s).then((d) => (d ? { signal: s, data: d } : null)))
  );

  for (const result of posMetas.filter(Boolean)) {
    const { signal, data } = result!;
    const w = signal.finalScore;

    for (const g of data.genres ?? []) {
      profile.preferredGenres[g.name] = (profile.preferredGenres[g.name] ?? 0) + w;
    }

    const cast: any[] = data.credits?.cast?.slice(0, 3) ?? [];
    for (const actor of cast) {
      profile.favoriteActors[actor.name] = (profile.favoriteActors[actor.name] ?? 0) + w;
      const existing = actorWeightMap.get(actor.id) ?? { id: actor.id, name: actor.name, weight: 0 };
      actorWeightMap.set(actor.id, { ...existing, weight: existing.weight + w });
    }

    const crew: any[] = data.credits?.crew ?? [];
    const directors = crew.filter((c: any) => c.job === "Director").slice(0, 2);
    for (const d of directors) {
      profile.favoriteDirectors[d.name] = (profile.favoriteDirectors[d.name] ?? 0) + w;
      const existing = directorWeightMap.get(d.id) ?? { id: d.id, name: d.name, weight: 0 };
      directorWeightMap.set(d.id, { ...existing, weight: existing.weight + w });
    }

    const date = data.release_date ?? data.first_air_date ?? "";
    if (date) {
      const year = parseInt(date.slice(0, 4));
      if (!isNaN(year)) {
        const decade = `${Math.floor(year / 10) * 10}s`;
        profile.preferredDecades[decade] = (profile.preferredDecades[decade] ?? 0) + w;
      }
    }
  }

  profile.favoriteActorIds = Array.from(actorWeightMap.values()).sort(
    (a, b) => b.weight - a.weight
  );
  profile.favoriteDirectorIds = Array.from(directorWeightMap.values()).sort(
    (a, b) => b.weight - a.weight
  );

  const negActorSet = new Set<string>();
  const negDirectorSet = new Set<string>();

  const negMetas = await Promise.all(
    negative.map((s) => fetchMeta(s).then((d) => (d ? { signal: s, data: d } : null)))
  );

  for (const result of negMetas.filter(Boolean)) {
    const { signal, data } = result!;
    for (const g of data.genres ?? []) {
      profile.dislikedGenres[g.name] =
        (profile.dislikedGenres[g.name] ?? 0) + Math.abs(signal.finalScore);
    }
    const cast: any[] = data.credits?.cast?.slice(0, 3) ?? [];
    for (const actor of cast) negActorSet.add(actor.name);
    const crew: any[] = data.credits?.crew ?? [];
    for (const d of crew.filter((c: any) => c.job === "Director")) negDirectorSet.add(d.name);
  }

  profile.negativeActorNames = Array.from(negActorSet);
  profile.negativeDirectorNames = Array.from(negDirectorSet);

  return profile;
}
