import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const REMINDERS_KEY = "streamwise_watch_reminders";

export interface WatchReminder {
  id: string;
  notifId: string;
  itemId: number;
  type: "movie" | "tv";
  title: string;
  posterPath: string | null;
  scheduledFor: string;
}

export async function getReminders(): Promise<WatchReminder[]> {
  try {
    const raw = await AsyncStorage.getItem(REMINDERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function saveReminders(reminders: WatchReminder[]): Promise<void> {
  await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(reminders));
}

export async function scheduleWatchReminder(
  itemId: number,
  type: "movie" | "tv",
  title: string,
  posterPath: string | null,
  scheduledFor: Date,
): Promise<WatchReminder | null> {
  if (Platform.OS === "web") return null;

  const { granted } = await Notifications.requestPermissionsAsync();
  if (!granted) return null;

  const secondsUntil = Math.floor((scheduledFor.getTime() - Date.now()) / 1000);
  if (secondsUntil <= 0) return null;

  const notifId = await Notifications.scheduleNotificationAsync({
    content: {
      title: "Time to Watch!",
      body: `Your reminder to watch "${title}" is here.`,
      data: { itemId, type },
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: secondsUntil,
    },
  });

  const reminder: WatchReminder = {
    id: Date.now().toString() + Math.random().toString(36).substr(2, 6),
    notifId,
    itemId,
    type,
    title,
    posterPath,
    scheduledFor: scheduledFor.toISOString(),
  };

  const existing = await getReminders();
  await saveReminders([...existing, reminder]);
  return reminder;
}

export async function cancelReminder(reminderId: string): Promise<void> {
  const reminders = await getReminders();
  const reminder = reminders.find((r) => r.id === reminderId);
  if (reminder) {
    await Notifications.cancelScheduledNotificationAsync(reminder.notifId).catch(() => {});
  }
  await saveReminders(reminders.filter((r) => r.id !== reminderId));
}

export async function getReminderForItem(itemId: number): Promise<WatchReminder | null> {
  const reminders = await getReminders();
  const now = new Date();
  return reminders.find(
    (r) => r.itemId === itemId && new Date(r.scheduledFor) > now,
  ) || null;
}

export async function cleanupExpiredReminders(): Promise<void> {
  const reminders = await getReminders();
  const now = new Date();
  const active = reminders.filter((r) => new Date(r.scheduledFor) > now);
  await saveReminders(active);
}
