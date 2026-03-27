export type UserSignals = {
  liked: { id: number; mediaType: string }[];
  disliked: { id: number; mediaType: string }[];
  watched: { id: number; mediaType: string; rating: number }[];
  watchlist: { id: number; mediaType: string }[];
};

export type PreferenceSignal = {
  id: number;
  mediaType: "movie" | "tv";
  finalScore: number;
};

function ratingToScore(rating: number): number {
  if (rating >= 9) return 5;
  if (rating >= 7) return 3;
  if (rating >= 5) return 0;
  if (rating >= 3) return -2;
  return -4;
}

export function buildPreferenceSignals(signals: UserSignals): PreferenceSignal[] {
  const scores = new Map<string, { id: number; mediaType: string; score: number }>();

  const upsert = (id: number, mediaType: string, delta: number) => {
    const k = `${mediaType}-${id}`;
    const entry = scores.get(k) ?? { id, mediaType, score: 0 };
    scores.set(k, { ...entry, score: entry.score + delta });
  };

  for (const item of signals.liked) upsert(item.id, item.mediaType, 3);
  for (const item of signals.disliked) upsert(item.id, item.mediaType, -4);
  for (const item of signals.watchlist) upsert(item.id, item.mediaType, 1);
  for (const item of signals.watched) upsert(item.id, item.mediaType, ratingToScore(item.rating));

  return Array.from(scores.values()).map((s) => ({
    id: s.id,
    mediaType: s.mediaType as "movie" | "tv",
    finalScore: s.score,
  }));
}

export function getPositiveSeeds(signals: PreferenceSignal[]): PreferenceSignal[] {
  return signals.filter((s) => s.finalScore > 0).sort((a, b) => b.finalScore - a.finalScore);
}

export function getNegativeIds(signals: PreferenceSignal[]): Set<string> {
  return new Set(signals.filter((s) => s.finalScore < 0).map((s) => `${s.mediaType}-${s.id}`));
}

export function getAllSignalIds(signals: UserSignals): Set<string> {
  const ids = new Set<string>();
  const add = (id: number, mt: string) => ids.add(`${mt}-${id}`);
  signals.liked.forEach((i) => add(i.id, i.mediaType));
  signals.disliked.forEach((i) => add(i.id, i.mediaType));
  signals.watched.forEach((i) => add(i.id, i.mediaType));
  signals.watchlist.forEach((i) => add(i.id, i.mediaType));
  return ids;
}
