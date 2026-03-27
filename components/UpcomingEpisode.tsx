import { useState, useCallback } from "react";
import { StyleSheet, View, Text, Pressable, Platform, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import {
  EpisodeInfo,
  formatAirDate,
  formatAirTime,
  isNotifEnabled,
  toggleNotifForShow,
} from "@/lib/episode-notifications";
import { addEpisodeToCalendar } from "@/lib/calendar-helper";
import Colors from "@/constants/colors";

export function UpcomingEpisodeBanner({
  episode,
  compact = false,
  seasonComplete,
}: {
  episode: EpisodeInfo;
  compact?: boolean;
  seasonComplete?: string;
}) {
  const [notifOn, setNotifOn] = useState(false);
  const ep = episode.episode;
  const airLabel = ep.airDate ? formatAirDate(ep.airDate) : "TBA";
  const airTimeLabel = formatAirTime(episode.networks, ep.airDate);
  const isUpcoming = episode.type === "upcoming";
  const isReturning = episode.status === "Returning Series";
  const showNotifyBtn = isUpcoming || isReturning;
  const airDate = (() => {
    if (!ep.airDate) return null;
    const cleanDate = ep.airDate.includes("T") ? ep.airDate.split("T")[0] : ep.airDate;
    const parts = cleanDate.split("-").map(Number);
    if (parts.length < 3 || parts.some(isNaN)) return null;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return isNaN(d.getTime()) ? null : d;
  })();
  const isTodayOrFuture = (() => {
    if (!airDate) return false;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return airDate >= todayStart;
  })();
  const showCalendarBtn = isUpcoming && isTodayOrFuture;

  useState(() => {
    isNotifEnabled(episode.showId).then(setNotifOn);
  });

  const handleNotifToggle = useCallback(async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const result = await toggleNotifForShow(episode.showId);
    setNotifOn(result);
    if (result) {
      if (Platform.OS !== "web") {
        Alert.alert(
          "Notifications Enabled",
          `You'll be notified when new episodes of ${episode.showName} air.`
        );
      }
    }
  }, [episode.showId, episode.showName]);

  const handleCalendar = useCallback(async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    if (Platform.OS === "web") {
      Alert.alert("Calendar", "Calendar events are only available on mobile devices.");
      return;
    }
    await addEpisodeToCalendar(episode);
  }, [episode]);

  if (compact) {
    return (
      <View style={styles.compactContainer}>
        <View style={styles.compactBadge}>
          <Ionicons
            name={isUpcoming ? "time-outline" : "checkmark-circle-outline"}
            size={12}
            color={isUpcoming ? Colors.dark.accent : Colors.dark.accentGreen}
          />
          <Text
            style={[
              styles.compactBadgeText,
              { color: isUpcoming ? Colors.dark.accent : Colors.dark.accentGreen },
            ]}
          >
            {isUpcoming
              ? `New ep ${airLabel}${airTimeLabel ? ` ${airTimeLabel}` : ""}`
              : `Latest: ${airLabel}${seasonComplete ? `   ${seasonComplete}` : ""}`}
          </Text>
        </View>
        {showNotifyBtn && (
          <View style={styles.compactActions}>
            <Pressable onPress={handleNotifToggle} hitSlop={6} style={styles.compactBtn}>
              <Ionicons
                name={notifOn ? "notifications" : "notifications-outline"}
                size={14}
                color={notifOn ? Colors.dark.accent : Colors.dark.textMuted}
              />
            </Pressable>
            {showCalendarBtn && Platform.OS !== "web" && (
              <Pressable onPress={handleCalendar} hitSlop={6} style={styles.compactBtn}>
                <Ionicons name="calendar-outline" size={14} color={Colors.dark.textMuted} />
              </Pressable>
            )}
          </View>
        )}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Ionicons
            name={isUpcoming ? "tv-outline" : "checkmark-circle-outline"}
            size={16}
            color={isUpcoming ? Colors.dark.accent : Colors.dark.accentGreen}
          />
          <Text style={styles.headerText}>
            {isUpcoming ? "Upcoming Episode" : "Latest Episode"}
          </Text>
        </View>
        <View
          style={[
            styles.dateBadge,
            {
              backgroundColor: isUpcoming
                ? "rgba(245,158,11,0.15)"
                : "rgba(16,185,129,0.15)",
            },
          ]}
        >
          <Text
            style={[
              styles.dateText,
              { color: isUpcoming ? Colors.dark.accent : Colors.dark.accentGreen },
            ]}
          >
            {airLabel}{airTimeLabel ? ` \u2022 ${airTimeLabel}` : ""}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        {ep.stillPath && (
          <Image
            source={{ uri: `https://image.tmdb.org/t/p/w300${ep.stillPath}` }}
            style={styles.still}
            contentFit="cover"
          />
        )}
        <View style={styles.info}>
          <Text style={styles.epLabel}>
            S{ep.seasonNumber} E{ep.episodeNumber}
          </Text>
          <Text style={styles.epName} numberOfLines={2}>
            {ep.name || "TBA"}
          </Text>
          {ep.overview ? (
            <Text style={styles.epOverview} numberOfLines={2}>
              {ep.overview}
            </Text>
          ) : null}
        </View>
      </View>

      {showNotifyBtn && (
        <View style={styles.actions}>
          <Pressable
            onPress={handleNotifToggle}
            style={({ pressed }) => [
              styles.actionBtn,
              notifOn && styles.actionBtnActive,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Ionicons
              name={notifOn ? "notifications" : "notifications-outline"}
              size={16}
              color={notifOn ? Colors.dark.accent : Colors.dark.textSecondary}
            />
            <Text
              style={[
                styles.actionText,
                notifOn && { color: Colors.dark.accent },
              ]}
            >
              {notifOn ? "Notify On" : "Notify Me"}
            </Text>
          </Pressable>

          {showCalendarBtn && Platform.OS !== "web" && (
            <Pressable
              onPress={handleCalendar}
              style={({ pressed }) => [
                styles.actionBtn,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={16}
                color={Colors.dark.textSecondary}
              />
              <Text style={styles.actionText}>Add to Calendar</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginTop: 16,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  headerText: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  dateBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  dateText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  body: {
    flexDirection: "row",
    paddingHorizontal: 14,
    gap: 10,
  },
  still: {
    width: 100,
    height: 56,
    borderRadius: 6,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  epLabel: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.5,
  },
  epName: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  epOverview: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
  actions: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  actionBtnActive: {
    backgroundColor: "rgba(245,158,11,0.12)",
    borderColor: "rgba(245,158,11,0.3)",
  },
  actionText: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  compactContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  compactBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  compactBadgeText: {
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
  compactActions: {
    flexDirection: "row",
    gap: 8,
  },
  compactBtn: {
    padding: 2,
  },
});
