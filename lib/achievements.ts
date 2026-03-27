import AsyncStorage from "@react-native-async-storage/async-storage";
import { getWatchedList, WatchedItem } from "./watched";
import { getWatchlist } from "./watchlist";
import { getLikedList } from "./preferences";
import { getStreak } from "./streaks";

const UNLOCKED_KEY = "streamwise_achievements_unlocked";
const NOTIFIED_KEY = "streamwise_achievements_notified";

export async function resetAchievements(): Promise<void> {
  await AsyncStorage.multiRemove([UNLOCKED_KEY, NOTIFIED_KEY]);
}

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: "watching" | "social" | "streak" | "collection";
  threshold: number;
  color: string;
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first_watch", title: "First Watch", description: "Rate your first movie or show", icon: "eye", category: "watching", threshold: 1, color: "#10B981" },
  { id: "five_star", title: "Getting Started", description: "Rate 5 movies or shows", icon: "star", category: "watching", threshold: 5, color: "#F59E0B" },
  { id: "binge_master", title: "Binge Master", description: "Rate 10 movies or shows", icon: "flame", category: "watching", threshold: 10, color: "#EF4444" },
  { id: "half_century", title: "Half Century", description: "Rate 50 movies or shows", icon: "trophy", category: "watching", threshold: 50, color: "#8B5CF6" },
  { id: "century_club", title: "Century Club", description: "Rate 100 movies or shows", icon: "medal", category: "watching", threshold: 100, color: "#F97316" },
  { id: "perfectionist", title: "Perfectionist", description: "Give a 10/10 rating", icon: "heart", category: "watching", threshold: 1, color: "#EC4899" },
  { id: "harsh_critic", title: "Harsh Critic", description: "Give a 1/10 rating", icon: "thumbs-down", category: "watching", threshold: 1, color: "#64748B" },
  { id: "movie_buff", title: "Movie Buff", description: "Rate 10 movies", icon: "film", category: "watching", threshold: 10, color: "#3B82F6" },
  { id: "tv_addict", title: "TV Addict", description: "Rate 10 TV shows", icon: "tv", category: "watching", threshold: 10, color: "#6366F1" },
  { id: "genre_explorer", title: "Genre Explorer", description: "Rate items across 5 different genres", icon: "compass", category: "watching", threshold: 5, color: "#14B8A6" },
  { id: "watchlist_builder", title: "Watchlist Builder", description: "Add 10 items to your watchlist", icon: "bookmark", category: "collection", threshold: 10, color: "#0EA5E9" },
  { id: "watchlist_hoarder", title: "Watchlist Hoarder", description: "Add 25 items to your watchlist", icon: "library", category: "collection", threshold: 25, color: "#A855F7" },
  { id: "thumbs_up", title: "Enthusiast", description: "Like 5 movies or shows", icon: "thumbs-up", category: "social", threshold: 5, color: "#10B981" },
  { id: "thumbs_up_pro", title: "Super Fan", description: "Like 20 movies or shows", icon: "heart-circle", category: "social", threshold: 20, color: "#F43F5E" },
  { id: "streak_3", title: "Streak Starter", description: "Maintain a 3-day watch streak", icon: "flash", category: "streak", threshold: 3, color: "#F59E0B" },
  { id: "streak_7", title: "Week Warrior", description: "Maintain a 7-day watch streak", icon: "bonfire", category: "streak", threshold: 7, color: "#EF4444" },
  { id: "streak_14", title: "Marathon Runner", description: "Maintain a 14-day watch streak", icon: "rocket", category: "streak", threshold: 14, color: "#8B5CF6" },
  { id: "streak_30", title: "Dedicated Viewer", description: "Maintain a 30-day watch streak", icon: "diamond", category: "streak", threshold: 30, color: "#F97316" },
];

async function getUnlocked(): Promise<UnlockedAchievement[]> {
  try {
    const data = await AsyncStorage.getItem(UNLOCKED_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

async function saveUnlocked(list: UnlockedAchievement[]): Promise<void> {
  await AsyncStorage.setItem(UNLOCKED_KEY, JSON.stringify(list));
}

export async function getNotifiedIds(): Promise<Set<string>> {
  try {
    const data = await AsyncStorage.getItem(NOTIFIED_KEY);
    return new Set(data ? JSON.parse(data) : []);
  } catch {
    return new Set();
  }
}

export async function markNotified(ids: string[]): Promise<void> {
  const current = await getNotifiedIds();
  ids.forEach((id) => current.add(id));
  await AsyncStorage.setItem(NOTIFIED_KEY, JSON.stringify(Array.from(current)));
}

export interface AchievementStatus {
  achievement: Achievement;
  unlocked: boolean;
  unlockedAt?: string;
  progress: number;
}

export async function getAllAchievementStatuses(): Promise<AchievementStatus[]> {
  const unlocked = await getUnlocked();
  const unlockedMap = new Map(unlocked.map((u) => [u.id, u.unlockedAt]));
  const progress = await computeProgress();

  return ACHIEVEMENTS.map((a) => ({
    achievement: a,
    unlocked: unlockedMap.has(a.id),
    unlockedAt: unlockedMap.get(a.id),
    progress: Math.min(progress[a.id] || 0, a.threshold),
  }));
}

async function computeProgress(): Promise<Record<string, number>> {
  const watched = await getWatchedList();
  const watchlist = await getWatchlist();
  const liked = await getLikedList();
  const streak = await getStreak();

  const movieCount = watched.filter((w) => w.mediaType === "movie").length;
  const tvCount = watched.filter((w) => w.mediaType === "tv").length;
  const has10 = watched.some((w) => w.rating === 10) ? 1 : 0;
  const has1 = watched.some((w) => w.rating === 1) ? 1 : 0;

  const genres = new Set<number>();
  for (const w of watched) {
    const genreIds = (w.item as any).genre_ids || [];
    genreIds.forEach((g: number) => genres.add(g));
  }

  return {
    first_watch: watched.length,
    five_star: watched.length,
    binge_master: watched.length,
    half_century: watched.length,
    century_club: watched.length,
    perfectionist: has10,
    harsh_critic: has1,
    movie_buff: movieCount,
    tv_addict: tvCount,
    genre_explorer: genres.size,
    watchlist_builder: watchlist.length,
    watchlist_hoarder: watchlist.length,
    thumbs_up: liked.length,
    thumbs_up_pro: liked.length,
    streak_3: streak.current,
    streak_7: streak.current,
    streak_14: streak.current,
    streak_30: streak.current,
  };
}

export async function checkAndUnlockAchievements(): Promise<Achievement[]> {
  const unlocked = await getUnlocked();
  const unlockedIds = new Set(unlocked.map((u) => u.id));
  const progress = await computeProgress();
  const newlyUnlocked: Achievement[] = [];

  for (const a of ACHIEVEMENTS) {
    if (unlockedIds.has(a.id)) continue;
    const current = progress[a.id] || 0;
    if (current >= a.threshold) {
      unlocked.push({ id: a.id, unlockedAt: new Date().toISOString() });
      newlyUnlocked.push(a);
    }
  }

  if (newlyUnlocked.length > 0) {
    await saveUnlocked(unlocked);
  }

  return newlyUnlocked;
}

export async function getUnlockedCount(): Promise<{ unlocked: number; total: number }> {
  const list = await getUnlocked();
  return { unlocked: list.length, total: ACHIEVEMENTS.length };
}
