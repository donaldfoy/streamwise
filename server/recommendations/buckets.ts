import type { RankedRecommendation } from "./ranker";

export type EasyTonightItem = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string;
  voteAverage: number;
  voteCount: number;
  popularity: number;
  releaseDate: string;
  overview: string;
  reason: string;
};

export type BecauseYouLikedItem = RankedRecommendation & { becauseOfTitle: string };

export type RecommendationBuckets = {
  bestMatch: RankedRecommendation[];
  becauseYouLiked: BecauseYouLikedItem[];
  hiddenGems: RankedRecommendation[];
  easyTonight: EasyTonightItem[];
};

function railKey(item: { id: number; mediaType: string }): string {
  return `${item.mediaType}-${item.id}`;
}

function dedupeByKey(items: RankedRecommendation[], seen: Set<string>): RankedRecommendation[] {
  return items.filter((item) => {
    const k = railKey(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// Round-robin interleave across seed groups for diversity
function interleaveSeedGroups(
  groups: Map<string, RankedRecommendation[]>
): RankedRecommendation[] {
  const arrays = Array.from(groups.values());
  const result: RankedRecommendation[] = [];
  const maxLen = Math.max(0, ...arrays.map((a) => a.length));
  for (let i = 0; i < maxLen; i++) {
    for (const arr of arrays) {
      if (i < arr.length) result.push(arr[i]);
    }
  }
  return result;
}

export function assembleBuckets(
  ranked: RankedRecommendation[],
  watchedIds: Set<number>,
  hiddenGemCandidates: RankedRecommendation[] = [],
  bylSeedIds: number[] = []
): Omit<RecommendationBuckets, "easyTonight"> & { easyTonight: EasyTonightItem[] } {
  const usedKeys = new Set<string>();

  // --- Bucket 1: Suggested for You (best overall fit with diversity constraints) ---
  const MAX_PER_SEED_BEST = 4;
  const MAX_PER_ACTOR_BEST = 3;
  const MAX_PER_DIRECTOR_BEST = 2;
  const seedCountsBest = new Map<string, number>();
  const actorCountsBest = new Map<number, number>();
  const directorCountsBest = new Map<number, number>();
  const bestMatch: RankedRecommendation[] = [];

  for (const r of ranked) {
    if (bestMatch.length >= 20) break;
    const k = railKey(r);
    if (usedKeys.has(k)) continue;

    const seedKey = r.seedTitle ?? "";
    if (seedKey && (seedCountsBest.get(seedKey) ?? 0) >= MAX_PER_SEED_BEST) continue;
    if (r.sourceActorId && (actorCountsBest.get(r.sourceActorId) ?? 0) >= MAX_PER_ACTOR_BEST) continue;
    if (r.sourceDirectorId && (directorCountsBest.get(r.sourceDirectorId) ?? 0) >= MAX_PER_DIRECTOR_BEST) continue;

    usedKeys.add(k);
    if (seedKey) seedCountsBest.set(seedKey, (seedCountsBest.get(seedKey) ?? 0) + 1);
    if (r.sourceActorId) actorCountsBest.set(r.sourceActorId, (actorCountsBest.get(r.sourceActorId) ?? 0) + 1);
    if (r.sourceDirectorId) directorCountsBest.set(r.sourceDirectorId, (directorCountsBest.get(r.sourceDirectorId) ?? 0) + 1);
    bestMatch.push(r);
  }

  // --- Bucket 2: Because You Liked (seed-anchored, not in bestMatch, interleaved across seeds) ---
  const MAX_PER_SEED_BYL = 3;

  const bylCandidates = ranked.filter(
    (r) => r.seedId !== undefined && watchedIds.has(r.seedId) && !usedKeys.has(railKey(r))
  );

  const seedGroups = new Map<string, RankedRecommendation[]>();
  for (const r of bylCandidates) {
    const key = r.seedTitle ?? String(r.seedId);
    if (!seedGroups.has(key)) seedGroups.set(key, []);
    const group = seedGroups.get(key)!;
    if (group.length < MAX_PER_SEED_BYL) group.push(r);
  }

  // Order seed groups so most recently watched seeds appear first (= section title)
  const orderedSeedGroups = new Map<string, RankedRecommendation[]>();
  if (bylSeedIds.length > 0) {
    // First: seeds in recency order (bylSeedIds are most-recent-first)
    for (const id of bylSeedIds) {
      for (const [key, group] of seedGroups) {
        if (group[0]?.seedId === id && !orderedSeedGroups.has(key)) {
          orderedSeedGroups.set(key, group);
        }
      }
    }
    // Then: any remaining seeds not in the recency list
    for (const [key, group] of seedGroups) {
      if (!orderedSeedGroups.has(key)) orderedSeedGroups.set(key, group);
    }
  }
  const bylInterleaved = interleaveSeedGroups(bylSeedIds.length > 0 ? orderedSeedGroups : seedGroups);
  const becauseYouLiked: BecauseYouLikedItem[] = [];
  for (const r of bylInterleaved) {
    if (becauseYouLiked.length >= 20) break;
    const k = railKey(r);
    if (usedKeys.has(k)) continue;
    usedKeys.add(k);
    becauseYouLiked.push({
      ...r,
      becauseOfTitle: r.seedTitle ?? "a title you watched",
    });
  }

  // --- Bucket 3: Hidden Gems (low-popularity, dedicated discover pool prioritized) ---
  const fallbackPool = ranked.filter(
    (r) => r.popularity < 50 && r.voteCount < 8000 && r.voteAverage >= 6.5
  );
  const gemPool =
    hiddenGemCandidates.length > 0
      ? [...hiddenGemCandidates, ...fallbackPool]
      : fallbackPool;
  const hiddenGems = dedupeByKey(gemPool, usedKeys).slice(0, 20);

  return { bestMatch, becauseYouLiked, hiddenGems, easyTonight: [] };
}

export function applyEasyTonightDedup(
  easyTonightItems: EasyTonightItem[],
  usedKeys: Set<string>
): EasyTonightItem[] {
  return easyTonightItems.filter((item) => {
    const k = railKey(item);
    if (usedKeys.has(k)) return false;
    usedKeys.add(k);
    return true;
  });
}

export function buildUsedKeys(
  bestMatch: RankedRecommendation[],
  becauseYouLiked: BecauseYouLikedItem[],
  hiddenGems: RankedRecommendation[]
): Set<string> {
  const keys = new Set<string>();
  [...bestMatch, ...becauseYouLiked, ...hiddenGems].forEach((i) => keys.add(railKey(i)));
  return keys;
}
