import AsyncStorage from "@react-native-async-storage/async-storage";

const STREAK_KEY = "streamwise_watch_streak";

export interface StreakData {
  current: number;
  longest: number;
  lastWatchDate: string | null;
}

function getDateString(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function daysBetween(dateStr1: string, dateStr2: string): number {
  const d1 = new Date(dateStr1 + "T00:00:00");
  const d2 = new Date(dateStr2 + "T00:00:00");
  return Math.round(Math.abs(d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
}

export async function getStreak(): Promise<StreakData> {
  try {
    const data = await AsyncStorage.getItem(STREAK_KEY);
    if (!data) return { current: 0, longest: 0, lastWatchDate: null };
    const streak: StreakData = JSON.parse(data);
    const today = getDateString(new Date());
    if (streak.lastWatchDate && daysBetween(streak.lastWatchDate, today) > 1) {
      streak.current = 0;
    }
    return streak;
  } catch {
    return { current: 0, longest: 0, lastWatchDate: null };
  }
}

export async function recordWatchDay(): Promise<StreakData> {
  const streak = await getStreak();
  const today = getDateString(new Date());

  if (streak.lastWatchDate === today) {
    return streak;
  }

  if (streak.lastWatchDate && daysBetween(streak.lastWatchDate, today) === 1) {
    streak.current += 1;
  } else if (streak.lastWatchDate && daysBetween(streak.lastWatchDate, today) === 0) {
    return streak;
  } else {
    streak.current = 1;
  }

  streak.lastWatchDate = today;
  if (streak.current > streak.longest) {
    streak.longest = streak.current;
  }

  await AsyncStorage.setItem(STREAK_KEY, JSON.stringify(streak));
  return streak;
}
