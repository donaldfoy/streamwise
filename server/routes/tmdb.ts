import { Router } from "express";
import type { Request, Response } from "express";
import { tmdbFetch } from "../lib/tmdb";

const router = Router();

router.get("/api/trending", async (_req: Request, res: Response) => {
  try {
    const page = (_req.query.page as string) || "1";
    const data = await tmdbFetch("/trending/all/week", { page });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch trending" });
  }
});

router.get("/api/movies/popular", async (_req: Request, res: Response) => {
  try {
    const page = (_req.query.page as string) || "1";
    const data = await tmdbFetch("/discover/movie", {
      sort_by: "vote_average.desc",
      "vote_count.gte": "8000",
      "vote_average.gte": "7.5",
      include_adult: "false",
      page,
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch popular movies" });
  }
});

router.get("/api/movies/now-playing", async (_req: Request, res: Response) => {
  try {
    const page = (_req.query.page as string) || "1";
    const today = new Date().toISOString().slice(0, 10);
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const fromStr = thirtyDaysAgo.toISOString().slice(0, 10);
    const data = await tmdbFetch("/discover/movie", {
      sort_by: "release_date.desc",
      "primary_release_date.gte": fromStr,
      "primary_release_date.lte": today,
      "vote_count.gte": "10",
      include_adult: "false",
      page,
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch now playing" });
  }
});

router.get("/api/tv/popular", async (_req: Request, res: Response) => {
  try {
    const page = (_req.query.page as string) || "1";
    const data = await tmdbFetch("/tv/popular", { page });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch popular TV" });
  }
});

router.get("/api/tv/top-rated", async (_req: Request, res: Response) => {
  try {
    const page = (_req.query.page as string) || "1";
    const data = await tmdbFetch("/tv/top_rated", { page });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch top rated TV" });
  }
});

router.get("/api/search", async (req: Request, res: Response) => {
  try {
    const query = req.query.q as string;
    const page = (req.query.page as string) || "1";
    if (!query) {
      return res.json({ results: [], total_results: 0 });
    }
    const [multiData, movieData, tvData] = await Promise.all([
      tmdbFetch("/search/multi", { query, page }),
      tmdbFetch("/search/movie", { query, page }),
      tmdbFetch("/search/tv", { query, page }),
    ]);

    const seen = new Set<string>();
    const combined: any[] = [];

    for (const item of (multiData.results || [])) {
      if (item.media_type === "movie" || item.media_type === "tv") {
        const key = `${item.media_type}-${item.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          combined.push(item);
        }
      }
    }

    for (const item of (movieData.results || [])) {
      const key = `movie-${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push({ ...item, media_type: "movie" });
      }
    }

    for (const item of (tvData.results || [])) {
      const key = `tv-${item.id}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push({ ...item, media_type: "tv" });
      }
    }

    combined.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));

    const personMatches = (multiData.results || [])
      .filter((item: any) => item.media_type === "person" && item.known_for_department === "Acting" && item.popularity > 1)
      .sort((a: any, b: any) => (b.popularity || 0) - (a.popularity || 0))
      .slice(0, 3)
      .map((p: any) => ({ id: p.id, name: p.name, profile_path: p.profile_path, popularity: p.popularity }));

    res.json({ results: combined, total_results: combined.length, suggested_actors: personMatches });
  } catch (err) {
    res.status(500).json({ error: "Failed to search" });
  }
});

router.get("/api/movie/:id", async (req: Request, res: Response) => {
  try {
    const data = await tmdbFetch(`/movie/${req.params.id}`, {
      append_to_response: "credits,videos,watch/providers,recommendations,similar,reviews",
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch movie details" });
  }
});

router.get("/api/tv/:id", async (req: Request, res: Response) => {
  try {
    const data = await tmdbFetch(`/tv/${req.params.id}`, {
      append_to_response: "credits,videos,watch/providers,recommendations,similar,reviews",
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch TV details" });
  }
});

router.get("/api/tv/:id/season/:seasonNumber", async (req: Request, res: Response) => {
  try {
    const data = await tmdbFetch(
      `/tv/${req.params.id}/season/${req.params.seasonNumber}`
    );
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch season details" });
  }
});

router.get("/api/person/:id", async (req: Request, res: Response) => {
  try {
    const data = await tmdbFetch(`/person/${req.params.id}`);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch person details" });
  }
});

router.get("/api/search/person", async (req: Request, res: Response) => {
  try {
    const query = req.query.q as string;
    if (!query) {
      return res.json({ results: [] });
    }
    const data = await tmdbFetch("/search/person", { query });
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to search people" });
  }
});

router.get("/api/person/:id/credits", async (req: Request, res: Response) => {
  try {
    const data = await tmdbFetch(`/person/${req.params.id}/combined_credits`);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch person credits" });
  }
});

router.get("/api/genres/movie", async (_req: Request, res: Response) => {
  try {
    const data = await tmdbFetch("/genre/movie/list");
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch genres" });
  }
});

router.get("/api/genres/tv", async (_req: Request, res: Response) => {
  try {
    const data = await tmdbFetch("/genre/tv/list");
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch genres" });
  }
});

router.get("/api/recommendations", async (req: Request, res: Response) => {
  try {
    const ids = req.query.ids as string;
    const types = req.query.types as string;
    if (!ids || !types) {
      return res.json({ results: [] });
    }
    const idList = ids.split(",");
    const typeList = types.split(",");
    const allRecs: any[] = [];
    const seen = new Set<number>();

    const fetches = idList.slice(0, 5).map(async (id, i) => {
      try {
        const mediaType = typeList[i] || "movie";
        const data = await tmdbFetch(`/${mediaType}/${id}`, {
          append_to_response: "recommendations",
        });
        const recs = data.recommendations?.results || [];
        for (const rec of recs) {
          if (!seen.has(rec.id) && rec.poster_path) {
            seen.add(rec.id);
            allRecs.push({
              ...rec,
              media_type: rec.media_type || mediaType,
            });
          }
        }
      } catch {}
    });

    await Promise.all(fetches);
    allRecs.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
    res.json({ results: allRecs.slice(0, 20) });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch recommendations" });
  }
});

router.post("/api/tv/upcoming-episodes", async (req: Request, res: Response) => {
  try {
    const { tvIds } = req.body as { tvIds: number[] };
    if (!tvIds || !Array.isArray(tvIds) || tvIds.length === 0) {
      return res.json({ episodes: [] });
    }

    const results: any[] = [];
    const fetches = tvIds.slice(0, 20).map(async (id) => {
      try {
        const data = await tmdbFetch(`/tv/${id}`);
        const nextEp = data.next_episode_to_air;
        const lastEp = data.last_episode_to_air;
        const networks = (data.networks || []).map((n: any) => n.name);
        if (nextEp) {
          results.push({
            showId: id,
            showName: data.name,
            posterPath: data.poster_path,
            backdropPath: data.backdrop_path,
            networks,
            episode: {
              id: nextEp.id,
              name: nextEp.name || "",
              overview: nextEp.overview || "",
              seasonNumber: nextEp.season_number,
              episodeNumber: nextEp.episode_number,
              airDate: nextEp.air_date || "",
              stillPath: nextEp.still_path,
            },
            status: data.status,
            type: "upcoming",
          });
        } else if (lastEp && data.status === "Returning Series") {
          results.push({
            showId: id,
            showName: data.name,
            posterPath: data.poster_path,
            backdropPath: data.backdrop_path,
            networks,
            episode: {
              id: lastEp.id,
              name: lastEp.name || "",
              overview: lastEp.overview || "",
              seasonNumber: lastEp.season_number,
              episodeNumber: lastEp.episode_number,
              airDate: lastEp.air_date || "",
              stillPath: lastEp.still_path,
            },
            status: data.status,
            type: "latest",
          });
        }
      } catch {}
    });

    await Promise.all(fetches);
    results.sort((a, b) => {
      const dateA = a.episode.airDate || "";
      const dateB = b.episode.airDate || "";
      return dateA.localeCompare(dateB);
    });
    res.json({ episodes: results });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch upcoming episodes" });
  }
});

router.post("/api/watch-providers/batch", async (req: Request, res: Response) => {
  try {
    const { items } = req.body as { items: { id: number; type: string }[] };
    if (!items || !Array.isArray(items)) {
      res.status(400).json({ error: "Missing items array" });
      return;
    }
    const results: Record<string, any> = {};
    const fetches = items.slice(0, 30).map(async ({ id, type }) => {
      try {
        const data = await tmdbFetch(`/${type}/${id}/watch/providers`);
        const us = data.results?.US;
        results[`${type}:${id}`] = {
          flatrate: (us?.flatrate || []).map((p: any) => ({ id: p.provider_id, name: p.provider_name })),
          ads: (us?.ads || []).map((p: any) => ({ id: p.provider_id, name: p.provider_name })),
          free: (us?.free || []).map((p: any) => ({ id: p.provider_id, name: p.provider_name })),
          rent: (us?.rent || []).map((p: any) => ({ id: p.provider_id, name: p.provider_name })),
          buy: (us?.buy || []).map((p: any) => ({ id: p.provider_id, name: p.provider_name })),
        };
      } catch {}
    });
    await Promise.all(fetches);
    res.json({ providers: results });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch watch providers" });
  }
});

router.get("/api/discover/movie", async (req: Request, res: Response) => {
  try {
    const params: Record<string, string> = {
      page: (req.query.page as string) || "1",
      sort_by: (req.query.sort_by as string) || "popularity.desc",
    };
    const passthrough = ["with_genres", "vote_count.gte", "with_watch_monetization_types", "watch_region", "with_watch_providers", "primary_release_date.gte", "primary_release_date.lte", "with_origin_country"];
    for (const key of passthrough) {
      if (req.query[key]) params[key] = req.query[key] as string;
    }
    const data = await tmdbFetch("/discover/movie", params);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to discover movies" });
  }
});

router.get("/api/discover/tv", async (req: Request, res: Response) => {
  try {
    const params: Record<string, string> = {
      page: (req.query.page as string) || "1",
      sort_by: (req.query.sort_by as string) || "popularity.desc",
    };
    const passthrough = ["with_genres", "vote_count.gte", "with_watch_monetization_types", "watch_region", "with_watch_providers", "first_air_date.gte", "first_air_date.lte", "with_origin_country"];
    for (const key of passthrough) {
      if (req.query[key]) params[key] = req.query[key] as string;
    }
    const data = await tmdbFetch("/discover/tv", params);
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: "Failed to discover TV shows" });
  }
});

export default router;
