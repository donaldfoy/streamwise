import type { Candidate, CandidateSource } from "./candidateGenerator";
import type { TasteProfile } from "./tasteProfile";

export type RankedRecommendation = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string;
  backdropPath: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  releaseDate: string;
  overview: string;
  score: number;
  explanation: string;
  seedTitle?: string;
  seedId?: number;
  runtime?: number;
  source?: CandidateSource;
  sourceActorId?: number;
  sourceActorName?: string;
  sourceDirectorId?: number;
  sourceDirectorName?: string;
};

const GENRE_ID_TO_NAME: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy",
  80: "Crime", 99: "Documentary", 18: "Drama", 10751: "Family",
  14: "Fantasy", 36: "History", 27: "Horror", 10402: "Music",
  9648: "Mystery", 10749: "Romance", 878: "Science Fiction",
  10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western",
  10759: "Action & Adventure", 10762: "Kids", 10763: "News",
  10764: "Reality", 10765: "Sci-Fi & Fantasy", 10766: "Soap",
  10767: "Talk", 10768: "War & Politics",
};

export interface RankOptions {
  preferredErasExplicit?: string[];
  contentTypeBiasPref?: "movies" | "tv" | "balanced";
}

export function rankCandidates(
  candidates: Candidate[],
  profile: TasteProfile,
  options: RankOptions = {}
): RankedRecommendation[] {
  const { preferredErasExplicit = [], contentTypeBiasPref = "balanced" } = options;
  const topGenres = Object.entries(profile.preferredGenres)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name]) => name);

  const dislikedGenres = new Set(
    Object.entries(profile.dislikedGenres)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name)
  );

  const topDecades = Object.entries(profile.preferredDecades)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([decade]) => decade);

  const topFavoriteActorNames = new Set(
    Object.entries(profile.favoriteActors)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name)
  );

  const topFavoriteDirectorNames = new Set(
    Object.entries(profile.favoriteDirectors)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name)
  );

  const negativeActorSet = new Set(profile.negativeActorNames ?? []);
  const negativeDirectorSet = new Set(profile.negativeDirectorNames ?? []);

  const blockedGenreIds = profile.blockedGenreIds ?? new Set<number>();

  return candidates
    .filter((c) => {
      if (blockedGenreIds.size === 0) return true;
      if (c.genreIds.length === 0) return true;
      return !c.genreIds.every((id) => blockedGenreIds.has(id));
    })
    .map((c) => {
      let score = 0;

      const candidateGenres = c.genreIds.map((id) => GENRE_ID_TO_NAME[id]).filter(Boolean);

      // Genre scoring
      const dislikedMatches = candidateGenres.filter((g) => dislikedGenres.has(g));
      if (dislikedMatches.length > 0) {
        score -= 15 * Math.min(dislikedMatches.length, 2);
      }

      const genreMatches = candidateGenres.filter((g) => topGenres.includes(g));
      score += genreMatches.length * 8;

      // Quality signals
      score += (c.voteAverage / 10) * 25;
      if (c.voteCount > 500) score += 5;
      if (c.voteCount > 2000) score += 3;
      if (c.language === "en") score += 3;

      // Decade preference — from inferred taste profile
      const year = parseInt(c.releaseDate.slice(0, 4));
      if (!isNaN(year)) {
        const decade = `${Math.floor(year / 10) * 10}s`;
        if (topDecades.includes(decade)) score += 5;
        // Explicit era preference from Settings (stronger signal)
        if (preferredErasExplicit.length > 0) {
          if (preferredErasExplicit.includes(decade)) {
            score += 10;
          } else {
            score -= 4;
          }
        }
      }

      // Content type bias from Settings
      if (contentTypeBiasPref === "movies" && c.mediaType === "tv") score -= 8;
      if (contentTypeBiasPref === "tv" && c.mediaType === "movie") score -= 8;

      // Mild popularity bonus (don't over-weight mainstream)
      score += Math.min(3, c.popularity / 200);

      // Actor preference scoring
      let actorBonus = false;
      let actorPenalty = false;
      if (c.sourceActorName) {
        if (topFavoriteActorNames.has(c.sourceActorName)) {
          score += 10;
          actorBonus = true;
        } else if (negativeActorSet.has(c.sourceActorName)) {
          score -= 10;
          actorPenalty = true;
        }
      }

      // Director preference scoring
      let directorBonus = false;
      let directorPenalty = false;
      if (c.sourceDirectorName) {
        if (topFavoriteDirectorNames.has(c.sourceDirectorName)) {
          score += 8;
          directorBonus = true;
        } else if (negativeDirectorSet.has(c.sourceDirectorName)) {
          score -= 8;
          directorPenalty = true;
        }
      }

      // Additional negative taste penalty: heavy genre overlap with disliked content
      if (dislikedMatches.length >= 2) score -= 8;

      // Build explanation from actual scoring factors
      let explanation = "";

      if (c.source === "seed_recommendation" && c.seedTitle) {
        explanation = `Because you liked ${c.seedTitle}`;
      } else if (c.source === "seed_similar" && c.seedTitle) {
        explanation = `Similar to ${c.seedTitle}`;
      } else if (c.source === "actor_discover" && c.sourceActorName) {
        explanation = `Features ${c.sourceActorName}, an actor you enjoy`;
      } else if (c.source === "director_discover" && c.sourceDirectorName) {
        explanation = `From ${c.sourceDirectorName}, a director you rate highly`;
      } else if (c.source === "genre_discover" && genreMatches.length > 0) {
        explanation = `A ${genreMatches[0].toLowerCase()} title matching your taste`;
      } else if (c.source === "trending_filtered" && genreMatches.length > 0) {
        explanation = `Trending in ${genreMatches[0].toLowerCase()}`;
      } else if (genreMatches.length > 0) {
        explanation = `Matches your taste for ${genreMatches[0].toLowerCase()}`;
      } else {
        explanation = "Highly rated and aligns with your taste";
      }

      // Enrich explanation with actor/director signals when they add real signal
      if (actorBonus && c.source !== "actor_discover" && c.sourceActorName) {
        explanation += ` · Features ${c.sourceActorName}`;
      } else if (directorBonus && c.source !== "director_discover" && c.sourceDirectorName) {
        explanation += ` · From a director you rate highly`;
      }

      return {
        id: c.id,
        mediaType: c.mediaType,
        title: c.title,
        posterPath: c.posterPath,
        backdropPath: c.backdropPath,
        voteAverage: c.voteAverage,
        voteCount: c.voteCount,
        popularity: c.popularity,
        releaseDate: c.releaseDate,
        overview: c.overview,
        score,
        explanation,
        seedTitle: c.seedTitle,
        seedId: c.seedId,
        runtime: c.runtime,
        source: c.source,
        sourceActorId: c.sourceActorId,
        sourceActorName: c.sourceActorName,
        sourceDirectorId: c.sourceDirectorId,
        sourceDirectorName: c.sourceDirectorName,
      };
    })
    .sort((a, b) => b.score - a.score);
}
