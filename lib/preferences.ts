import AsyncStorage from "@react-native-async-storage/async-storage";

const LIKED_KEY = "streamwise_liked";
const DISLIKED_KEY = "streamwise_disliked";
const HIDDEN_KEY = "streamwise_hidden";
const SKIP_HIDE_DIALOG_KEY = "streamwise_skip_hide_dialog";
const BLOCKED_GENRES_KEY = "streamwise_blocked_genres";

export const PREFERENCE_GENRES = [
  { ids: [16], label: "Animation" },
  { ids: [28, 10759], label: "Action" },
  { ids: [35], label: "Comedy" },
  { ids: [80], label: "Crime" },
  { ids: [99], label: "Documentary" },
  { ids: [18], label: "Drama" },
  { ids: [14], label: "Fantasy" },
  { ids: [27], label: "Horror" },
  { ids: [10402], label: "Musical" },
  { ids: [9648], label: "Mystery" },
  { ids: [10764], label: "Reality TV" },
  { ids: [10749], label: "Romance" },
  { ids: [878, 10765], label: "Sci-Fi" },
  { ids: [53], label: "Thriller" },
  { ids: [10752], label: "War" },
  { ids: [37], label: "Western" },
] as const;

export type PreferenceGenre = (typeof PREFERENCE_GENRES)[number];

export async function getBlockedGenres(): Promise<number[]> {
  try {
    const data = await AsyncStorage.getItem(BLOCKED_GENRES_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function toggleBlockedGenre(genreIds: number[]): Promise<number[]> {
  const current = await getBlockedGenres();
  const anyBlocked = genreIds.some((id) => current.includes(id));
  let updated: number[];
  if (anyBlocked) {
    updated = current.filter((id) => !genreIds.includes(id));
  } else {
    updated = [...current, ...genreIds.filter((id) => !current.includes(id))];
  }
  await AsyncStorage.setItem(BLOCKED_GENRES_KEY, JSON.stringify(updated));
  return updated;
}

export interface PreferenceItem {
  id: number;
  mediaType: string;
  addedAt: string;
  genreIds?: number[];
}

export async function getLikedList(): Promise<PreferenceItem[]> {
  try {
    const data = await AsyncStorage.getItem(LIKED_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function getDislikedList(): Promise<PreferenceItem[]> {
  try {
    const data = await AsyncStorage.getItem(DISLIKED_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function getHiddenList(): Promise<PreferenceItem[]> {
  try {
    const data = await AsyncStorage.getItem(HIDDEN_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function addLiked(id: number, mediaType: string): Promise<void> {
  const liked = await getLikedList();
  if (liked.some((l) => l.id === id)) return;
  const disliked = await getDislikedList();
  await AsyncStorage.setItem(DISLIKED_KEY, JSON.stringify(disliked.filter((d) => d.id !== id)));
  liked.unshift({ id, mediaType, addedAt: new Date().toISOString() });
  await AsyncStorage.setItem(LIKED_KEY, JSON.stringify(liked));
}

export async function addDisliked(id: number, mediaType: string): Promise<void> {
  const disliked = await getDislikedList();
  if (disliked.some((d) => d.id === id)) return;
  const liked = await getLikedList();
  await AsyncStorage.setItem(LIKED_KEY, JSON.stringify(liked.filter((l) => l.id !== id)));
  disliked.unshift({ id, mediaType, addedAt: new Date().toISOString() });
  await AsyncStorage.setItem(DISLIKED_KEY, JSON.stringify(disliked));
}

export async function addHidden(id: number, mediaType: string, genreIds?: number[]): Promise<void> {
  const hidden = await getHiddenList();
  if (hidden.some((h) => h.id === id)) return;
  hidden.unshift({ id, mediaType, addedAt: new Date().toISOString(), genreIds });
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
}

export async function removeHidden(id: number): Promise<void> {
  const hidden = await getHiddenList();
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden.filter((h) => h.id !== id)));
}

export async function removePreference(id: number): Promise<void> {
  const liked = await getLikedList();
  const disliked = await getDislikedList();
  await AsyncStorage.setItem(LIKED_KEY, JSON.stringify(liked.filter((l) => l.id !== id)));
  await AsyncStorage.setItem(DISLIKED_KEY, JSON.stringify(disliked.filter((d) => d.id !== id)));
}

export async function getPreference(id: number): Promise<"liked" | "disliked" | null> {
  const liked = await getLikedList();
  if (liked.some((l) => l.id === id)) return "liked";
  const disliked = await getDislikedList();
  if (disliked.some((d) => d.id === id)) return "disliked";
  return null;
}

export async function isHiddenTitle(id: number): Promise<boolean> {
  const hidden = await getHiddenList();
  return hidden.some((h) => h.id === id);
}

export async function getDislikedIds(): Promise<number[]> {
  const list = await getDislikedList();
  return list.map((d) => d.id);
}

export async function getHiddenIds(): Promise<number[]> {
  const list = await getHiddenList();
  return list.map((h) => h.id);
}

export async function getHiddenKeys(): Promise<Set<string>> {
  const list = await getHiddenList();
  return new Set(list.map((h) => `${h.mediaType}-${h.id}`));
}

export async function getLikedIds(): Promise<{ id: number; mediaType: string }[]> {
  const list = await getLikedList();
  return list.map((l) => ({ id: l.id, mediaType: l.mediaType }));
}

export async function getSkipHideDialog(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(SKIP_HIDE_DIALOG_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function setSkipHideDialog(value: boolean): Promise<void> {
  await AsyncStorage.setItem(SKIP_HIDE_DIALOG_KEY, value ? "true" : "false");
}

const ENGLISH_ONLY_KEY = "streamwise_english_only";
const PREFERRED_ERAS_KEY = "streamwise_preferred_eras";
const CONTENT_TYPE_BIAS_KEY = "streamwise_content_type_bias";

export const PREFERENCE_ERAS = [
  { label: "1970s", from: 1970, to: 1979 },
  { label: "1980s", from: 1980, to: 1989 },
  { label: "1990s", from: 1990, to: 1999 },
  { label: "2000s", from: 2000, to: 2009 },
  { label: "2010s", from: 2010, to: 2019 },
  { label: "2020s", from: 2020, to: 2029 },
];

export async function getPreferredEras(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(PREFERRED_ERAS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export async function togglePreferredEra(label: string): Promise<string[]> {
  const current = await getPreferredEras();
  const updated = current.includes(label)
    ? current.filter((e) => e !== label)
    : [...current, label];
  await AsyncStorage.setItem(PREFERRED_ERAS_KEY, JSON.stringify(updated));
  return updated;
}

export type ContentTypeBias = "movies" | "tv" | "balanced";

export async function getContentTypeBias(): Promise<ContentTypeBias> {
  try {
    const val = await AsyncStorage.getItem(CONTENT_TYPE_BIAS_KEY);
    return (val as ContentTypeBias) || "balanced";
  } catch { return "balanced"; }
}

export async function setContentTypeBias(bias: ContentTypeBias): Promise<void> {
  await AsyncStorage.setItem(CONTENT_TYPE_BIAS_KEY, bias);
}

export async function resetRecommendationSignals(): Promise<void> {
  await AsyncStorage.multiRemove([LIKED_KEY, DISLIKED_KEY]);
}

export async function getEnglishOnly(): Promise<boolean> {
  try {
    const val = await AsyncStorage.getItem(ENGLISH_ONLY_KEY);
    return val === "true";
  } catch {
    return false;
  }
}

export async function setEnglishOnly(value: boolean): Promise<void> {
  await AsyncStorage.setItem(ENGLISH_ONLY_KEY, value ? "true" : "false");
}
