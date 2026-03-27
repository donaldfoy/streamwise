import AsyncStorage from "@react-native-async-storage/async-storage";
import { pushActivity } from "./social-activity";

const PROGRESS_KEY = "streamwise_watch_progress";

export interface EpisodeProgress {
  episodeNumber: number;
  seasonNumber: number;
  watchedAt: string;
}

export interface ShowProgress {
  showId: number;
  episodes: EpisodeProgress[];
}

async function getAllProgress(): Promise<Record<number, ShowProgress>> {
  try {
    const data = await AsyncStorage.getItem(PROGRESS_KEY);
    return data ? JSON.parse(data) : {};
  } catch {
    return {};
  }
}

async function saveAllProgress(progress: Record<number, ShowProgress>) {
  await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
}

export async function getShowProgress(showId: number): Promise<ShowProgress> {
  const all = await getAllProgress();
  return all[showId] || { showId, episodes: [] };
}

export async function isEpisodeWatched(
  showId: number,
  seasonNumber: number,
  episodeNumber: number
): Promise<boolean> {
  const progress = await getShowProgress(showId);
  return progress.episodes.some(
    (e) => e.seasonNumber === seasonNumber && e.episodeNumber === episodeNumber
  );
}

export async function toggleEpisode(
  showId: number,
  seasonNumber: number,
  episodeNumber: number
): Promise<ShowProgress> {
  const all = await getAllProgress();
  if (!all[showId]) {
    all[showId] = { showId, episodes: [] };
  }
  const idx = all[showId].episodes.findIndex(
    (e) => e.seasonNumber === seasonNumber && e.episodeNumber === episodeNumber
  );
  if (idx >= 0) {
    all[showId].episodes.splice(idx, 1);
  } else {
    all[showId].episodes.push({
      episodeNumber,
      seasonNumber,
      watchedAt: new Date().toISOString(),
    });
  }
  await saveAllProgress(all);
  return all[showId];
}

export async function markSeasonWatched(
  showId: number,
  seasonNumber: number,
  totalEpisodes: number,
  showName?: string
): Promise<ShowProgress> {
  const all = await getAllProgress();
  if (!all[showId]) {
    all[showId] = { showId, episodes: [] };
  }
  const existing = all[showId].episodes.filter(
    (e) => e.seasonNumber !== seasonNumber
  );
  const now = new Date().toISOString();
  for (let i = 1; i <= totalEpisodes; i++) {
    existing.push({ episodeNumber: i, seasonNumber, watchedAt: now });
  }
  all[showId].episodes = existing;
  await saveAllProgress(all);
  pushActivity({
    activityType: "season_complete",
    titleId: showId,
    mediaType: "tv",
    titleName: showName,
    seasonNumber,
  });
  return all[showId];
}

export async function unmarkSeasonWatched(
  showId: number,
  seasonNumber: number
): Promise<ShowProgress> {
  const all = await getAllProgress();
  if (!all[showId]) {
    return { showId, episodes: [] };
  }
  all[showId].episodes = all[showId].episodes.filter(
    (e) => e.seasonNumber !== seasonNumber
  );
  await saveAllProgress(all);
  return all[showId];
}

export function getSeasonProgress(
  progress: ShowProgress,
  seasonNumber: number,
  totalEpisodes: number
): { watched: number; total: number; percent: number } {
  const watched = progress.episodes.filter(
    (e) => e.seasonNumber === seasonNumber
  ).length;
  return {
    watched: Math.min(watched, totalEpisodes),
    total: totalEpisodes,
    percent: totalEpisodes > 0 ? Math.min(watched / totalEpisodes, 1) : 0,
  };
}

export function getTotalProgress(
  progress: ShowProgress,
  totalEpisodes: number
): { watched: number; total: number; percent: number } {
  const watched = progress.episodes.length;
  return {
    watched: Math.min(watched, totalEpisodes),
    total: totalEpisodes,
    percent: totalEpisodes > 0 ? Math.min(watched / totalEpisodes, 1) : 0,
  };
}
