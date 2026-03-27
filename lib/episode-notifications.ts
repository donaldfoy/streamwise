import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { getWatchlist } from "./watchlist";
import { apiRequest } from "./query-client";

const NOTIF_PREFS_KEY = "streamwise_episode_notifs";
const SCHEDULED_KEY = "streamwise_scheduled_notifs";

export interface EpisodeInfo {
  showId: number;
  showName: string;
  posterPath: string | null;
  backdropPath: string | null;
  networks?: string[];
  episode: {
    id: number;
    name: string;
    overview: string;
    seasonNumber: number;
    episodeNumber: number;
    airDate: string;
    stillPath: string | null;
  };
  status: string;
  type: "upcoming" | "latest";
}

const NETWORK_AIR_TIMES: Record<string, { hour: number; minute: number; tz: string }> = {
  "HBO": { hour: 21, minute: 0, tz: "America/New_York" },
  "Max": { hour: 21, minute: 0, tz: "America/New_York" },
  "Netflix": { hour: 0, minute: 0, tz: "America/Los_Angeles" },
  "Disney+": { hour: 0, minute: 0, tz: "America/Los_Angeles" },
  "Hulu": { hour: 0, minute: 0, tz: "America/New_York" },
  "Apple TV+": { hour: 0, minute: 0, tz: "America/Los_Angeles" },
  "Amazon": { hour: 0, minute: 0, tz: "America/New_York" },
  "Prime Video": { hour: 0, minute: 0, tz: "America/New_York" },
  "Peacock": { hour: 0, minute: 0, tz: "America/New_York" },
  "Paramount+": { hour: 0, minute: 0, tz: "America/Los_Angeles" },
  "AMC": { hour: 21, minute: 0, tz: "America/New_York" },
  "AMC+": { hour: 21, minute: 0, tz: "America/New_York" },
  "FX": { hour: 22, minute: 0, tz: "America/New_York" },
  "FX on Hulu": { hour: 0, minute: 0, tz: "America/New_York" },
  "Showtime": { hour: 21, minute: 0, tz: "America/New_York" },
  "Starz": { hour: 0, minute: 0, tz: "America/New_York" },
  "CBS": { hour: 21, minute: 0, tz: "America/New_York" },
  "NBC": { hour: 21, minute: 0, tz: "America/New_York" },
  "ABC": { hour: 21, minute: 0, tz: "America/New_York" },
  "FOX": { hour: 21, minute: 0, tz: "America/New_York" },
  "The CW": { hour: 20, minute: 0, tz: "America/New_York" },
  "Crunchyroll": { hour: 0, minute: 0, tz: "America/Los_Angeles" },
  "Adult Swim": { hour: 0, minute: 0, tz: "America/New_York" },
  "TNT": { hour: 21, minute: 0, tz: "America/New_York" },
  "USA Network": { hour: 22, minute: 0, tz: "America/New_York" },
  "BET+": { hour: 0, minute: 0, tz: "America/New_York" },
  "Tubi": { hour: 0, minute: 0, tz: "America/Los_Angeles" },
};

export function getAirTimeForNetwork(networks?: string[]): { hour: number; minute: number; tz: string } | null {
  if (!networks || networks.length === 0) return null;
  for (const network of networks) {
    const match = NETWORK_AIR_TIMES[network];
    if (match) return match;
  }
  return null;
}

export function formatAirTime(networks?: string[], airDateStr?: string): string | null {
  try {
    const airTime = getAirTimeForNetwork(networks);
    if (!airTime) return null;

    const dateStr = airDateStr || new Date().toISOString().split("T")[0];
    const parts = dateStr.split("-");
    if (parts.length < 3) return null;
    const [year, month, day] = parts.map(Number);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

    const originDate = new Date(Date.UTC(year, month - 1, day, airTime.hour, airTime.minute, 0));
    if (isNaN(originDate.getTime())) return null;

    const originTzStr = originDate.toLocaleString("en-US", { timeZone: airTime.tz, hour12: false });
    const localTzStr = originDate.toLocaleString("en-US", { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, hour12: false });

    const parseDateStr = (s: string): Date => {
      const [datePart, timePart] = s.split(", ");
      const [m, d, y] = datePart.split("/").map(Number);
      const [hh, mm, ss] = timePart.split(":").map(Number);
      return new Date(y, m - 1, d, hh === 24 ? 0 : hh, mm, ss);
    };

    const originLocal = parseDateStr(originTzStr);
    const userLocal = parseDateStr(localTzStr);
    if (isNaN(originLocal.getTime()) || isNaN(userLocal.getTime())) return null;

    const offsetMs = userLocal.getTime() - originLocal.getTime();
    const airInUserTz = new Date(year, month - 1, day, airTime.hour, airTime.minute, 0);
    airInUserTz.setTime(airInUserTz.getTime() + offsetMs);

    if (isNaN(airInUserTz.getTime())) return null;

    const formatted = airInUserTz.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: airInUserTz.getMinutes() > 0 ? "2-digit" : undefined,
      hour12: true,
      timeZoneName: "short",
    });

    return formatted;
  } catch {
    return null;
  }
}

interface ScheduledNotif {
  showId: number;
  episodeId: number;
  notifId: string;
  airDate: string;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web") return false;

  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;

  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

export async function isNotifEnabled(showId: number): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(NOTIF_PREFS_KEY);
    const prefs: number[] = data ? JSON.parse(data) : [];
    return prefs.includes(showId);
  } catch {
    return false;
  }
}

export async function toggleNotifForShow(showId: number): Promise<boolean> {
  try {
    const data = await AsyncStorage.getItem(NOTIF_PREFS_KEY);
    let prefs: number[] = data ? JSON.parse(data) : [];
    const enabled = prefs.includes(showId);

    if (enabled) {
      prefs = prefs.filter((id) => id !== showId);
      await cancelNotifsForShow(showId);
    } else {
      const hasPermission = await requestNotificationPermissions();
      if (!hasPermission) return false;
      prefs.push(showId);
    }

    await AsyncStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(prefs));
    return !enabled;
  } catch {
    return false;
  }
}

export async function getEnabledShowIds(): Promise<number[]> {
  try {
    const data = await AsyncStorage.getItem(NOTIF_PREFS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

async function getScheduledNotifs(): Promise<ScheduledNotif[]> {
  try {
    const data = await AsyncStorage.getItem(SCHEDULED_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

async function saveScheduledNotifs(notifs: ScheduledNotif[]) {
  await AsyncStorage.setItem(SCHEDULED_KEY, JSON.stringify(notifs));
}

async function cancelNotifsForShow(showId: number) {
  const scheduled = await getScheduledNotifs();
  const toCancel = scheduled.filter((n) => n.showId === showId);
  for (const n of toCancel) {
    await Notifications.cancelScheduledNotificationAsync(n.notifId);
  }
  const remaining = scheduled.filter((n) => n.showId !== showId);
  await saveScheduledNotifs(remaining);
}

export async function scheduleEpisodeNotification(ep: EpisodeInfo): Promise<string | null> {
  if (Platform.OS === "web") return null;
  if (!ep.episode.airDate) return null;

  const airDate = new Date(ep.episode.airDate + "T00:00:00");
  const now = new Date();

  if (airDate <= now) return null;

  const scheduled = await getScheduledNotifs();
  const existing = scheduled.find(
    (n) => n.showId === ep.showId && n.episodeId === ep.episode.id
  );
  if (existing) return existing.notifId;

  const notifDate = new Date(airDate);
  notifDate.setHours(9, 0, 0, 0);

  const secondsUntil = Math.max(1, (notifDate.getTime() - now.getTime()) / 1000);

  const notifId = await Notifications.scheduleNotificationAsync({
    content: {
      title: `New Episode: ${ep.showName}`,
      body: `S${ep.episode.seasonNumber}E${ep.episode.episodeNumber} "${ep.episode.name}" airs today!`,
      data: { showId: ep.showId, type: "tv" },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: secondsUntil,
    },
  });

  scheduled.push({
    showId: ep.showId,
    episodeId: ep.episode.id,
    notifId,
    airDate: ep.episode.airDate,
  });
  await saveScheduledNotifs(scheduled);

  return notifId;
}

export async function checkAndScheduleUpcomingEpisodes(): Promise<EpisodeInfo[]> {
  try {
    const watchlist = await getWatchlist();
    const tvShows = watchlist.filter(
      (item) => item.media_type === "tv" || item.first_air_date
    );

    if (tvShows.length === 0) return [];

    const tvIds = tvShows.map((s) => s.id);

    const res = await apiRequest("POST", "/api/tv/upcoming-episodes", { tvIds });
    const data = await res.json();
    const episodes: EpisodeInfo[] = data.episodes || [];

    const enabledIds = await getEnabledShowIds();

    for (const ep of episodes) {
      if (enabledIds.includes(ep.showId) && ep.type === "upcoming") {
        await scheduleEpisodeNotification(ep);
      }
    }

    return episodes;
  } catch {
    return [];
  }
}

export function formatAirDate(dateStr: string): string {
  try {
    if (!dateStr || typeof dateStr !== "string") return "TBA";

    const cleanDate = dateStr.includes("T") ? dateStr.split("T")[0] : dateStr;
    const parts = cleanDate.split("-");
    if (parts.length < 3) return dateStr;

    const [year, month, day] = parts.map(Number);
    if (isNaN(year) || isNaN(month) || isNaN(day)) return dateStr;

    const date = new Date(year, month - 1, day);
    if (isNaN(date.getTime())) return dateStr;

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());

    if (target.getTime() === today.getTime()) return "Today";
    if (target.getTime() === tomorrow.getTime()) return "Tomorrow";

    const diff = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diff > 0 && diff <= 7) return `In ${diff} days`;
    if (diff < 0) {
      const absDiff = Math.abs(diff);
      if (absDiff === 1) return "Yesterday";
      if (absDiff <= 7) return `${absDiff} days ago`;
    }

    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  } catch {
    return dateStr || "TBA";
  }
}
