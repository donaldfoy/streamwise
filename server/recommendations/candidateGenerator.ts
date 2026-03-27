import { tmdbFetch } from "../lib/tmdb";
import type { PreferenceSignal } from "./preferenceModel";
import type { TasteProfile } from "./tasteProfile";

const GENRE_NAME_TO_ID: Record<string, number> = {
  "Action": 28, "Adventure": 12, "Animation": 16, "Comedy": 35,
  "Crime": 80, "Documentary": 99, "Drama": 18, "Family": 10751,
  "Fantasy": 14, "History": 36, "Horror": 27, "Music": 10402,
  "Mystery": 9648, "Romance": 10749, "Science Fiction": 878,
  "TV Movie": 10770, "Thriller": 53, "War": 10752, "Western": 37,
};

const TV_GENRE_NAME_TO_ID: Record<string, number> = {
  "Action & Adventure": 10759, "Animation": 16, "Comedy": 35,
  "Crime": 80, "Documentary": 99, "Drama": 18, "Family": 10751,
  "Kids": 10762, "Mystery": 9648, "News": 10763, "Reality": 10764,
  "Sci-Fi & Fantasy": 10765, "Soap": 10766, "Talk": 10767,
  "War & Politics": 10768, "Western": 37,
};

export type CandidateSource =
  | "seed_recommendation"
  | "seed_similar"
  | "genre_discover"
  | "actor_discover"
  | "director_discover"
  | "trending_filtered";

export type Candidate = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string;
  backdropPath: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  genreIds: number[];
  releaseDate: string;
  overview: string;
  language: string;
  runtime?: number;
  source: CandidateSource;
  seedTitle?: string;
  seedId?: number;
  sourceActorId?: number;
  sourceActorName?: string;
  sourceDirectorId?: number;
  sourceDirectorName?: string;
};

export async function generateHiddenGemCandidates(
  tasteProfile: TasteProfile,
  excludedIds: Set<string>
): Promise<Candidate[]> {
  const candidateMap = new Map<string, Candidate>();

  const add = (item: any, mediaType: "movie" | "tv") => {
    if (!item?.poster_path) return;
    const k = `${mediaType}-${item.id}`;
    if (excludedIds.has(k) || candidateMap.has(k)) return;
    candidateMap.set(k, {
      id: item.id,
      mediaType,
      title: item.title ?? item.name ?? "",
      posterPath: item.poster_path,
      backdropPath: item.backdrop_path ?? "",
      voteAverage: item.vote_average ?? 0,
      voteCount: item.vote_count ?? 0,
      popularity: item.popularity ?? 0,
      genreIds: item.genre_ids ?? [],
      releaseDate: item.release_date ?? item.first_air_date ?? "",
      overview: item.overview ?? "",
      language: item.original_language ?? "en",
      source: "genre_discover",
    });
  };

  const topGenreNames = Object.entries(tasteProfile.preferredGenres)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  const fetches: Promise<void>[] = [];

  for (const genreName of topGenreNames) {
    const movieGenreId = GENRE_NAME_TO_ID[genreName];
    if (movieGenreId) {
      fetches.push(
        tmdbFetch("/discover/movie", {
          sort_by: "vote_average.desc",
          "vote_count.gte": "50",
          "vote_count.lte": "8000",
          "popularity.lte": "40",
          with_genres: String(movieGenreId),
          include_adult: "false",
        })
          .then((d) => (d.results ?? []).slice(0, 10).forEach((item: any) => add(item, "movie")))
          .catch(() => {})
      );
    }

    const tvGenreId = TV_GENRE_NAME_TO_ID[genreName];
    if (tvGenreId) {
      fetches.push(
        tmdbFetch("/discover/tv", {
          sort_by: "vote_average.desc",
          "vote_count.gte": "50",
          "vote_count.lte": "8000",
          "popularity.lte": "40",
          with_genres: String(tvGenreId),
          include_adult: "false",
        })
          .then((d) => (d.results ?? []).slice(0, 10).forEach((item: any) => add(item, "tv")))
          .catch(() => {})
      );
    }
  }

  await Promise.all(fetches);
  return Array.from(candidateMap.values());
}

export async function generateCandidates(
  positive: PreferenceSignal[],
  allSignalIds: Set<string>,
  tasteProfile: TasteProfile,
  bylSeeds?: { id: number; mediaType: "movie" | "tv" }[]
): Promise<Candidate[]> {
  const candidateMap = new Map<string, Candidate>();

  const add = (
    item: any,
    mediaType: "movie" | "tv",
    source: CandidateSource,
    extras?: Partial<Candidate>
  ) => {
    if (!item?.poster_path) return;
    const k = `${mediaType}-${item.id}`;
    if (allSignalIds.has(k) || candidateMap.has(k)) return;
    candidateMap.set(k, {
      id: item.id,
      mediaType,
      title: item.title ?? item.name ?? "",
      posterPath: item.poster_path,
      backdropPath: item.backdrop_path ?? "",
      voteAverage: item.vote_average ?? 0,
      voteCount: item.vote_count ?? 0,
      popularity: item.popularity ?? 0,
      genreIds: item.genre_ids ?? [],
      releaseDate: item.release_date ?? item.first_air_date ?? "",
      overview: item.overview ?? "",
      language: item.original_language ?? "en",
      runtime: item.runtime,
      source,
      ...extras,
    });
  };

  const fetchSeed = (s: { id: number; mediaType: "movie" | "tv" }): Promise<void> =>
    (async () => {
      const [titleData, recData, simData] = await Promise.all([
        tmdbFetch(`/${s.mediaType}/${s.id}`).catch(() => null),
        tmdbFetch(`/${s.mediaType}/${s.id}/recommendations`).catch(() => ({ results: [] })),
        tmdbFetch(`/${s.mediaType}/${s.id}/similar`).catch(() => ({ results: [] })),
      ]);
      const seedTitle = titleData?.title ?? titleData?.name ?? "a title you liked";
      for (const item of (recData.results ?? []).slice(0, 12)) {
        const mt = (item.media_type as "movie" | "tv") || s.mediaType;
        add(item, mt, "seed_recommendation", { seedTitle, seedId: s.id });
      }
      for (const item of (simData.results ?? []).slice(0, 8)) {
        add(item, s.mediaType, "seed_similar", { seedTitle, seedId: s.id });
      }
    })();

  // General seeds: top positive signals by score (drive bestMatch candidates)
  const seeds = positive.slice(0, 5);
  const generalSeedKeys = new Set(seeds.map((s) => `${s.mediaType}-${s.id}`));
  const allFetches: Promise<void>[] = [];

  // Source 1 & 2: Seed recommendations + similar (general pool)
  for (const s of seeds) {
    allFetches.push(fetchSeed(s));
  }

  // BYL-specific seeds: most recently watched (not already in general seeds)
  // These ensure "Because You Watched" anchors to recency, not score alone
  for (const s of bylSeeds ?? []) {
    if (!generalSeedKeys.has(`${s.mediaType}-${s.id}`)) {
      allFetches.push(fetchSeed(s));
    }
  }

  // Source 3: Genre-based discovery using top 3 preferred genres
  const topGenres = Object.entries(tasteProfile.preferredGenres)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  for (const genreName of topGenres) {
    const movieGenreId = GENRE_NAME_TO_ID[genreName];
    if (movieGenreId) {
      allFetches.push(
        tmdbFetch("/discover/movie", {
          sort_by: "vote_average.desc",
          "vote_count.gte": "200",
          with_genres: String(movieGenreId),
          include_adult: "false",
          page: "1",
        })
          .then((d) =>
            (d.results ?? []).slice(0, 10).forEach((item: any) => add(item, "movie", "genre_discover"))
          )
          .catch(() => {})
      );
    }
    const tvGenreId = TV_GENRE_NAME_TO_ID[genreName];
    if (tvGenreId) {
      allFetches.push(
        tmdbFetch("/discover/tv", {
          sort_by: "vote_average.desc",
          "vote_count.gte": "100",
          with_genres: String(tvGenreId),
          include_adult: "false",
          page: "1",
        })
          .then((d) =>
            (d.results ?? []).slice(0, 10).forEach((item: any) => add(item, "tv", "genre_discover"))
          )
          .catch(() => {})
      );
    }
  }

  // Source 4: Actor-based discovery using top 3 favorite actors
  const topActors = tasteProfile.favoriteActorIds.slice(0, 3);
  for (const actor of topActors) {
    allFetches.push(
      tmdbFetch("/discover/movie", {
        with_cast: String(actor.id),
        sort_by: "vote_average.desc",
        "vote_count.gte": "100",
        include_adult: "false",
      })
        .then((d) =>
          (d.results ?? []).slice(0, 8).forEach((item: any) =>
            add(item, "movie", "actor_discover", {
              sourceActorId: actor.id,
              sourceActorName: actor.name,
            })
          )
        )
        .catch(() => {})
    );
    allFetches.push(
      tmdbFetch("/discover/tv", {
        with_cast: String(actor.id),
        sort_by: "vote_average.desc",
        "vote_count.gte": "50",
        include_adult: "false",
      })
        .then((d) =>
          (d.results ?? []).slice(0, 6).forEach((item: any) =>
            add(item, "tv", "actor_discover", {
              sourceActorId: actor.id,
              sourceActorName: actor.name,
            })
          )
        )
        .catch(() => {})
    );
  }

  // Source 5: Director-based discovery using top 2 favorite directors (movies only)
  const topDirectors = tasteProfile.favoriteDirectorIds.slice(0, 2);
  for (const director of topDirectors) {
    allFetches.push(
      tmdbFetch("/discover/movie", {
        with_crew: String(director.id),
        sort_by: "vote_average.desc",
        "vote_count.gte": "100",
        include_adult: "false",
      })
        .then((d) =>
          (d.results ?? []).slice(0, 8).forEach((item: any) =>
            add(item, "movie", "director_discover", {
              sourceDirectorId: director.id,
              sourceDirectorName: director.name,
            })
          )
        )
        .catch(() => {})
    );
  }

  // Source 6: Trending (weekly) filtered through taste profile
  allFetches.push(
    tmdbFetch("/trending/all/week")
      .then((d) => {
        for (const item of (d.results ?? []).slice(0, 15)) {
          const mt = item.media_type === "tv" ? "tv" : "movie";
          add(item, mt, "trending_filtered");
        }
      })
      .catch(() => {})
  );

  await Promise.all(allFetches);
  return Array.from(candidateMap.values());
}
