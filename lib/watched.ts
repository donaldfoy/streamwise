import AsyncStorage from "@react-native-async-storage/async-storage";
import { TMDBItem } from "./types";
import { pushActivity } from "./social-activity";

const WATCHED_KEY = "streamwise_watched";

export interface WatchedItem {
  item: TMDBItem;
  rating: number;
  watchedAt: string;
  mediaType: string;
}

export async function getWatchedList(): Promise<WatchedItem[]> {
  try {
    const data = await AsyncStorage.getItem(WATCHED_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function addWatched(item: TMDBItem, rating: number, mediaType: string): Promise<WatchedItem[]> {
  const list = await getWatchedList();
  const idx = list.findIndex((w) => w.item.id === item.id);
  const entry: WatchedItem = {
    item,
    rating,
    watchedAt: new Date().toISOString(),
    mediaType,
  };
  if (idx >= 0) {
    list[idx] = entry;
  } else {
    list.unshift(entry);
  }
  await AsyncStorage.setItem(WATCHED_KEY, JSON.stringify(list));
  pushActivity({
    activityType: "rated",
    titleId: item.id,
    mediaType: (mediaType as "movie" | "tv") ?? "movie",
    titleName: item.title ?? item.name ?? undefined,
    posterPath: item.poster_path ?? undefined,
    rating,
  });
  return list;
}

export async function removeWatched(id: number): Promise<WatchedItem[]> {
  let list = await getWatchedList();
  list = list.filter((w) => w.item.id !== id);
  await AsyncStorage.setItem(WATCHED_KEY, JSON.stringify(list));
  return list;
}

export async function getWatchedEntry(id: number): Promise<WatchedItem | null> {
  const list = await getWatchedList();
  return list.find((w) => w.item.id === id) || null;
}

export async function getHighRatedIds(): Promise<{ id: number; mediaType: string }[]> {
  const list = await getWatchedList();
  return list
    .filter((w) => w.rating >= 8)
    .map((w) => ({ id: w.item.id, mediaType: w.mediaType }));
}
