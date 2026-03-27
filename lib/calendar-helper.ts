import * as Calendar from "expo-calendar";
import { Platform, Alert } from "react-native";
import { EpisodeInfo } from "./episode-notifications";

async function getOrCreateCalendar(): Promise<string | null> {
  if (Platform.OS === "web") return null;

  const { status } = await Calendar.requestCalendarPermissionsAsync();
  if (status !== "granted") {
    Alert.alert(
      "Calendar Access Needed",
      "Please enable calendar access in your device settings to add episode reminders."
    );
    return null;
  }

  const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const defaultCalendar = calendars.find(
    (c) =>
      c.allowsModifications &&
      (c.isPrimary || c.source?.name === "iCloud" || c.source?.name === "Default")
  );

  if (defaultCalendar) return defaultCalendar.id;

  const writableCalendar = calendars.find((c) => c.allowsModifications);
  if (writableCalendar) return writableCalendar.id;

  if (Platform.OS === "ios") {
    const defaultSource = calendars.find(
      (c) => c.source?.type === Calendar.CalendarType.LOCAL
    )?.source;
    if (defaultSource) {
      const newCalId = await Calendar.createCalendarAsync({
        title: "StreamWise",
        color: "#6366F1",
        entityType: Calendar.EntityTypes.EVENT,
        sourceId: defaultSource.id,
        source: defaultSource,
        name: "StreamWise",
        ownerAccount: "personal",
        accessLevel: Calendar.CalendarAccessLevel.OWNER,
      });
      return newCalId;
    }
  }

  return null;
}

export async function addEpisodeToCalendar(ep: EpisodeInfo): Promise<boolean> {
  try {
    const calendarId = await getOrCreateCalendar();
    if (!calendarId) return false;

    const airDate = new Date(ep.episode.airDate + "T00:00:00");
    const startDate = new Date(airDate);
    startDate.setHours(20, 0, 0, 0);
    const endDate = new Date(startDate);
    endDate.setHours(21, 0, 0, 0);

    const title = `${ep.showName} - S${ep.episode.seasonNumber}E${ep.episode.episodeNumber}`;
    const notes = ep.episode.name
      ? `"${ep.episode.name}"\n\n${ep.episode.overview || ""}`
      : ep.episode.overview || "";

    await Calendar.createEventAsync(calendarId, {
      title,
      notes,
      startDate,
      endDate,
      alarms: [{ relativeOffset: -60 }],
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });

    Alert.alert(
      "Added to Calendar",
      `${title} has been added to your calendar for ${airDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}.`
    );

    return true;
  } catch (err) {
    Alert.alert("Error", "Could not add event to calendar. Please try again.");
    return false;
  }
}
