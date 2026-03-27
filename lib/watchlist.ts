import AsyncStorage from "@react-native-async-storage/async-storage";
import { TMDBItem } from "./types";
import { pushActivity } from "./social-activity";

const WATCHLIST_KEY = "streamwise_watchlist";

export async function getWatchlist(): Promise<TMDBItem[]> {
  try {
    const data = await AsyncStorage.getItem(WATCHLIST_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function addToWatchlist(item: TMDBItem): Promise<TMDBItem[]> {
  const list = await getWatchlist();
  const exists = list.some((i) => i.id === item.id);
  if (!exists) {
    const itemWithDate = { ...item, addedAt: new Date().toISOString().slice(0, 10) };
    list.unshift(itemWithDate as any);
    await AsyncStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
    pushActivity({
      activityType: "watchlist_add",
      titleId: item.id,
      mediaType: (item.media_type as "movie" | "tv") ?? "movie",
      titleName: item.title ?? item.name ?? undefined,
      posterPath: item.poster_path ?? undefined,
    });
  }
  return list;
}

export async function removeFromWatchlist(id: number): Promise<TMDBItem[]> {
  let list = await getWatchlist();
  list = list.filter((i) => i.id !== id);
  await AsyncStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
  return list;
}

export async function isInWatchlist(id: number): Promise<boolean> {
  const list = await getWatchlist();
  return list.some((i) => i.id === id);
}
