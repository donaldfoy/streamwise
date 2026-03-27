import AsyncStorage from "@react-native-async-storage/async-storage";

const CACHE_PREFIX = "streamwise_cache_";
const CACHE_INDEX_KEY = "streamwise_cache_index";
const MAX_CACHE_ENTRIES = 150;

function cacheKey(queryKey: readonly unknown[]): string {
  return CACHE_PREFIX + JSON.stringify(queryKey);
}

async function touchIndex(key: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_INDEX_KEY);
    let index: string[] = raw ? JSON.parse(raw) : [];
    index = index.filter((k) => k !== key);
    index.push(key);
    if (index.length > MAX_CACHE_ENTRIES) {
      const toRemove = index.splice(0, index.length - MAX_CACHE_ENTRIES);
      await AsyncStorage.multiRemove(toRemove);
    }
    await AsyncStorage.setItem(CACHE_INDEX_KEY, JSON.stringify(index));
  } catch {}
}

export async function getCachedData<T>(queryKey: readonly unknown[]): Promise<T | undefined> {
  try {
    const key = cacheKey(queryKey);
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return undefined;
    touchIndex(key).catch(() => {});
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export async function setCachedData(queryKey: readonly unknown[], data: unknown): Promise<void> {
  try {
    const key = cacheKey(queryKey);
    await AsyncStorage.setItem(key, JSON.stringify(data));
    await touchIndex(key);
  } catch {}
}

export async function restoreQueryCache(queryClient: any): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_INDEX_KEY);
    if (!raw) return;
    const index: string[] = JSON.parse(raw);
    const pairs = await AsyncStorage.multiGet(index);
    for (const [key, value] of pairs) {
      if (!value || !key) continue;
      try {
        const data = JSON.parse(value);
        const queryKey = JSON.parse(key.replace(CACHE_PREFIX, ""));
        queryClient.setQueryData(queryKey, data);
      } catch {}
    }
  } catch {}
}

export async function clearOfflineCache(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CACHE_INDEX_KEY);
    if (!raw) return;
    const index: string[] = JSON.parse(raw);
    await AsyncStorage.multiRemove([...index, CACHE_INDEX_KEY]);
  } catch {}
}
