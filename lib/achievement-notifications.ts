import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { Achievement, checkAndUnlockAchievements, getNotifiedIds, markNotified } from "./achievements";

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const { status: existing } = await Notifications.getPermissionsAsync();
  if (existing === "granted") return true;
  const { status } = await Notifications.requestPermissionsAsync();
  return status === "granted";
}

export async function checkAchievementsAndNotify(): Promise<Achievement[]> {
  const newlyUnlocked = await checkAndUnlockAchievements();
  if (newlyUnlocked.length === 0) return [];

  if (Platform.OS === "web") return newlyUnlocked;

  const notified = await getNotifiedIds();
  const toNotify = newlyUnlocked.filter((a) => !notified.has(a.id));
  if (toNotify.length === 0) return newlyUnlocked;

  const hasPermission = await requestNotificationPermission();
  if (!hasPermission) return newlyUnlocked;

  for (const achievement of toNotify) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Achievement Unlocked!",
        body: `${achievement.title} — ${achievement.description}`,
        sound: "default",
      },
      trigger: null,
    });
  }

  await markNotified(toNotify.map((a) => a.id));
  return newlyUnlocked;
}
