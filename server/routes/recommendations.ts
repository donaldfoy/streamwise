import { Router } from "express";
import type { Request, Response } from "express";
import { buildPreferenceSignals, getPositiveSeeds, getAllSignalIds, getNegativeIds } from "../recommendations/preferenceModel";
import type { UserSignals } from "../recommendations/preferenceModel";
import { buildTasteProfile } from "../recommendations/tasteProfile";
import type { HiddenItem } from "../recommendations/tasteProfile";
import type { TasteProfile } from "../recommendations/tasteProfile";
import { generateCandidates, generateHiddenGemCandidates } from "../recommendations/candidateGenerator";
import { rankCandidates } from "../recommendations/ranker";
import { assembleBuckets, buildUsedKeys, applyEasyTonightDedup } from "../recommendations/buckets";
import type { EasyTonightItem } from "../recommendations/buckets";
import { tmdbFetch } from "../lib/tmdb";

const router = Router();

type CacheEntry = { data: any; expiresAt: number };
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 20 * 60 * 1000;

type WatchlistAddedItem = {
  id: number;
  mediaType: string;
  title: string;
  posterPath: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  releaseDate: string;
  overview: string;
};

type ExtendedSignals = UserSignals & {
  notificationList?: { id: number }[];
  watchlistAddedToday?: WatchlistAddedItem[];
  subscribedProviderIds?: number[];
  hiddenItems?: HiddenItem[];
  blockedGenreIds?: number[];
  englishOnly?: boolean;
};

const ANIMATION_GENRE_ID = 16;

function makeCacheKey(signals: UserSignals, providerIds: number[], hiddenItems: HiddenItem[], blockedGenreIds: number[] = [], englishOnly = false): string {
  const animationSkulled = hiddenItems.filter((h) => h.genreIds?.includes(ANIMATION_GENRE_ID)).length;
  return [
    ...[
      ...signals.liked.map((i) => `L${i.id}`),
      ...signals.disliked.map((i) => `D${i.id}`),
      ...signals.watched.map((i) => `W${i.id}r${i.rating}`),
      ...signals.watchlist.map((i) => `Q${i.id}`),
    ].sort(),
    `P${[...providerIds].sort((a, b) => a - b).join("_")}`,
    `AS${animationSkulled}`,
    `BG${[...blockedGenreIds].sort((a, b) => a - b).join("_")}`,
    `EO${englishOnly ? "1" : "0"}`,
  ].join(",");
}

function todayString(): string {
  return new Date().toISOString().slice(0, 10);
}

// Returns true if the title has flatrate/free/ad-supported streaming on at least one
// of the user's subscribed services. If subscribedProviderIds is empty, any streaming
// availability qualifies. Titles available only for rent/buy (in theaters or digital
// purchase) return false.
function isAvailableToStream(
  watchProvidersResult: any,
  subscribedProviderIds: number[]
): boolean {
  const us = watchProvidersResult?.results?.US;
  if (!us) return false;
  const streaming: any[] = [
    ...(us.flatrate ?? []),
    ...(us.free ?? []),
    ...(us.ads ?? []),
  ];
  if (streaming.length === 0) return false; // In theaters or rent/buy only
  if (subscribedProviderIds.length === 0) return true; // Any streaming OK
  return streaming.some((p: any) => subscribedProviderIds.includes(p.provider_id));
}

async function buildEasyTonight(
  notificationList: { id: number }[],
  watchlistAddedToday: WatchlistAddedItem[],
  watchedIds: Set<number>,
  subscribedProviderIds: number[]
): Promise<EasyTonightItem[]> {
  const today = todayString();
  const items: EasyTonightItem[] = [];

  // TV shows: new episode today AND available on a subscribed streaming service
  const tvChecks = notificationList.slice(0, 12).map(async ({ id }) => {
    try {
      const [data, providerData] = await Promise.all([
        tmdbFetch(`/tv/${id}`),
        tmdbFetch(`/tv/${id}/watch/providers`).catch(() => null),
      ]);

      const nextAir: string | undefined = data.next_episode_to_air?.air_date;
      const lastAir: string | undefined = data.last_episode_to_air?.air_date;
      if (nextAir !== today && lastAir !== today) return;

      if (!isAvailableToStream(providerData, subscribedProviderIds)) return;

      items.push({
        id,
        mediaType: "tv",
        title: data.name ?? data.title ?? "",
        posterPath: data.poster_path ?? "",
        voteAverage: data.vote_average ?? 0,
        voteCount: data.vote_count ?? 0,
        popularity: data.popularity ?? 0,
        releaseDate: nextAir ?? lastAir ?? today,
        overview: data.overview ?? "",
        reason: "New episode today",
      });
    } catch {
      // skip shows that fail
    }
  });

  await Promise.all(tvChecks);

  // Movies: added to watchlist today AND available on a subscribed streaming service
  // (never in theaters or rent/buy-only)
  const movieChecks = watchlistAddedToday
    .filter((movie) => movie.mediaType === "movie" && !watchedIds.has(movie.id))
    .map(async (movie) => {
      try {
        const providerData = await tmdbFetch(`/movie/${movie.id}/watch/providers`);
        if (!isAvailableToStream(providerData, subscribedProviderIds)) return;
        items.push({
          id: movie.id,
          mediaType: "movie",
          title: movie.title,
          posterPath: movie.posterPath,
          voteAverage: movie.voteAverage,
          voteCount: movie.voteCount,
          popularity: movie.popularity,
          releaseDate: movie.releaseDate,
          overview: movie.overview,
          reason: "Available to stream tonight",
        });
      } catch {
        // skip if provider check fails
      }
    });

  await Promise.all(movieChecks);

  return items;
}

function summarizeProfile(profile: TasteProfile) {
  return {
    topGenres: Object.entries(profile.preferredGenres)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name),
    topActors: Object.entries(profile.favoriteActors)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name),
    prefersMoviesVsTv:
      profile.mediaTypeBias.movie > profile.mediaTypeBias.tv * 1.5
        ? "movie"
        : profile.mediaTypeBias.tv > profile.mediaTypeBias.movie * 1.5
        ? "tv"
        : "balanced",
  };
}

const EMPTY_BUCKETS = { bestMatch: [], becauseYouLiked: [], hiddenGems: [], easyTonight: [] };

router.post("/api/recommendations/personalized", async (req: Request, res: Response) => {
  try {
    const body = req.body as ExtendedSignals;
    const signals: UserSignals = {
      liked: body.liked ?? [],
      disliked: body.disliked ?? [],
      watched: body.watched ?? [],
      watchlist: body.watchlist ?? [],
    };
    const notificationList = body.notificationList ?? [];
    const watchlistAddedToday = body.watchlistAddedToday ?? [];
    const subscribedProviderIds: number[] = body.subscribedProviderIds ?? [];
    const hiddenItems: HiddenItem[] = body.hiddenItems ?? [];
    const blockedGenreIds: number[] = body.blockedGenreIds ?? [];
    const englishOnly: boolean = body.englishOnly ?? false;
    const preferredErasExplicit: string[] = body.preferredErasExplicit ?? [];
    const contentTypeBiasPref: "movies" | "tv" | "balanced" = body.contentTypeBiasPref ?? "balanced";

    const hasPersonalSignals =
      signals.liked.length > 0 ||
      signals.watched.length > 0 ||
      signals.watchlist.length > 0;

    const watchedIds = new Set(signals.watched.map((w) => w.id));

    if (!hasPersonalSignals && notificationList.length === 0 && watchlistAddedToday.length === 0) {
      return res.json({ buckets: EMPTY_BUCKETS });
    }

    const cacheKey = makeCacheKey(signals, subscribedProviderIds, hiddenItems, blockedGenreIds, englishOnly);
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return res.json(cached.data);
    }

    let bestMatch: any[] = [];
    let becauseYouLiked: any[] = [];
    let hiddenGems: any[] = [];
    let profileSummary: ReturnType<typeof summarizeProfile> | undefined;

    const [easyTonightRaw] = await Promise.all([
      buildEasyTonight(notificationList, watchlistAddedToday, watchedIds, subscribedProviderIds),
      hasPersonalSignals
        ? (async () => {
            const preferenceSignals = buildPreferenceSignals(signals);
            const positive = getPositiveSeeds(preferenceSignals);
            if (positive.length === 0) return;

            const allIds = getAllSignalIds(signals);
            const negativeIds = getNegativeIds(preferenceSignals);
            const combinedExcluded = new Set([...allIds, ...negativeIds]);

            const tasteProfile = await buildTasteProfile(preferenceSignals, hiddenItems);

            // Recently watched seeds (most recent first — client sends in that order).
            // These anchor the "Because You Watched" bucket to recency, not score.
            const bylSeeds = signals.watched
              .filter((w) => w.rating >= 5)
              .slice(0, 3)
              .map((w) => ({ id: w.id, mediaType: w.mediaType as "movie" | "tv" }));

            // All generators run in parallel once we have the taste profile
            const [rawCandidates, rawHiddenGems] = await Promise.all([
              generateCandidates(positive, combinedExcluded, tasteProfile, bylSeeds),
              generateHiddenGemCandidates(tasteProfile, combinedExcluded),
            ]);

            // Filter out any candidate whose genre list overlaps a user-blocked genre
            const blockedSet = new Set(blockedGenreIds);
            const filterByGenre = <T extends { genreIds: number[] }>(items: T[]): T[] =>
              blockedSet.size === 0
                ? items
                : items.filter((c) => !c.genreIds.some((g) => blockedSet.has(g)));
            const filterByLanguage = <T extends { language: string }>(items: T[]): T[] =>
              englishOnly ? items.filter((c) => c.language === "en") : items;
            const candidates = filterByLanguage(filterByGenre(rawCandidates));
            const hiddenGemRaw = filterByLanguage(filterByGenre(rawHiddenGems));

            const rankOpts = { preferredErasExplicit, contentTypeBiasPref };
            const ranked = rankCandidates(candidates, tasteProfile, rankOpts);
            const rankedGems = rankCandidates(hiddenGemRaw, tasteProfile, rankOpts);
            const bylSeedIds = bylSeeds.map((s) => s.id);
            const assembled = assembleBuckets(ranked, watchedIds, rankedGems, bylSeedIds);

            bestMatch = assembled.bestMatch;
            becauseYouLiked = assembled.becauseYouLiked;
            hiddenGems = assembled.hiddenGems;
            profileSummary = summarizeProfile(tasteProfile);

            if (process.env.NODE_ENV !== "production") {
              const bySource = candidates.reduce((acc, c) => {
                acc[c.source] = (acc[c.source] ?? 0) + 1;
                return acc;
              }, {} as Record<string, number>);
              console.log("[Recs Diagnostics]", {
                positiveSeeds: positive.length,
                negativeSeeds: signals.disliked.length,
                totalCandidates: candidates.length,
                bySource,
                hiddenGemCandidates: hiddenGemRaw.length,
                excluded: combinedExcluded.size,
                buckets: {
                  bestMatch: assembled.bestMatch.length,
                  becauseYouLiked: assembled.becauseYouLiked.length,
                  hiddenGems: assembled.hiddenGems.length,
                },
              });
            }
          })()
        : Promise.resolve(),
    ]);

    const usedKeys = buildUsedKeys(bestMatch, becauseYouLiked, hiddenGems);
    const easyTonight = applyEasyTonightDedup(easyTonightRaw, usedKeys);

    const response = {
      profileSummary,
      buckets: { bestMatch, becauseYouLiked, hiddenGems, easyTonight },
    };

    cache.set(cacheKey, { data: response, expiresAt: Date.now() + CACHE_TTL_MS });

    res.json(response);
  } catch (err) {
    console.error("Personalized recommendations error:", err);
    res.status(500).json({ error: "Failed to generate personalized recommendations" });
  }
});

export default router;
