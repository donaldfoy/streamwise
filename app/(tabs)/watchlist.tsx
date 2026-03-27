import { useCallback, useState, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  SectionList,
  Pressable,
  Alert,
  Platform,
  Share,
} from "react-native";
import { useFocusEffect } from "expo-router";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { TMDBItem, TVEpisodeStub, getMediaType, getTitle, getYear } from "@/lib/types";
import { getWatchlist, removeFromWatchlist } from "@/lib/watchlist";
import { SearchResultItem } from "@/components/SearchResultItem";
import { UpcomingEpisodeBanner } from "@/components/UpcomingEpisode";
import {
  EpisodeInfo,
  checkAndScheduleUpcomingEpisodes,
} from "@/lib/episode-notifications";
import { getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";

function navigateToDetail(item: TMDBItem) {
  const type = getMediaType(item);
  router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(item.id) } });
}

function buildShareLink(watchlist: TMDBItem[]): string {
  const items = watchlist
    .slice(0, 50)
    .map((item) => `${getMediaType(item)}:${item.id}`)
    .join(",");
  const baseUrl = getApiUrl();
  return `${baseUrl}api/share/watchlist?items=${items}`;
}

function buildShareText(watchlist: TMDBItem[]): string {
  const lines = watchlist.slice(0, 20).map((item, i) => {
    const title = getTitle(item);
    const year = getYear(item);
    const type = getMediaType(item) === "movie" ? "Movie" : "TV";
    return `${i + 1}. ${title}${year ? ` (${year})` : ""} [${type}]`;
  });
  let text = `My StreamWise Watchlist\n\n${lines.join("\n")}`;
  if (watchlist.length > 20) {
    text += `\n...and ${watchlist.length - 20} more`;
  }
  return text;
}

interface TVStatus {
  nextEpisode: TVEpisodeStub | null;
  lastEpisode: TVEpisodeStub | null;
  numberOfSeasons: number;
}

function sortByDateDesc(a: string | undefined, b: string | undefined): number {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return new Date(b).getTime() - new Date(a).getTime();
}

function formatAirDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function WatchlistScreen() {
  const insets = useSafeAreaInsets();
  const [watchlist, setWatchlist] = useState<TMDBItem[]>([]);
  const [tvStatuses, setTvStatuses] = useState<Map<number, TVStatus>>(new Map());
  const [upcomingEpisodes, setUpcomingEpisodes] = useState<EpisodeInfo[]>([]);
  const [shareMenuVisible, setShareMenuVisible] = useState(false);
  const webTopInset = Platform.OS === "web" ? 67 : 0;

  const now = new Date();

  const tvShows = watchlist
    .filter((item) => getMediaType(item) === "tv")
    .sort((a, b) => {
      const sa = tvStatuses.get(a.id);
      const sb = tvStatuses.get(b.id);
      const nextA = sa?.nextEpisode?.air_date;
      const nextB = sb?.nextEpisode?.air_date;
      const isFutureA = nextA ? new Date(nextA) > now : false;
      const isFutureB = nextB ? new Date(nextB) > now : false;
      // Currently airing (future episode scheduled) → top, soonest first
      if (isFutureA && isFutureB) return new Date(nextA!).getTime() - new Date(nextB!).getTime();
      if (isFutureA) return -1;
      if (isFutureB) return 1;
      // Both ended/paused → sort by last episode date, newest first
      const lastA = sa?.lastEpisode?.air_date || a.last_air_date || a.first_air_date;
      const lastB = sb?.lastEpisode?.air_date || b.last_air_date || b.first_air_date;
      return sortByDateDesc(lastA, lastB);
    });

  const movies = watchlist
    .filter((item) => getMediaType(item) === "movie")
    .sort((a, b) => sortByDateDesc(a.release_date, b.release_date));

  const sections = [
    ...(tvShows.length > 0 ? [{ title: "TV Shows", data: tvShows }] : []),
    ...(movies.length > 0 ? [{ title: "Movies", data: movies }] : []),
  ];

  const loadWatchlist = useCallback(async () => {
    const list = await getWatchlist();
    setWatchlist(list);
    // Fetch live TV show statuses in parallel
    const tvItems = list.filter((item) => getMediaType(item) === "tv");
    if (tvItems.length === 0) return;
    const apiBase = getApiUrl();
    const results = await Promise.allSettled(
      tvItems.map((item) =>
        fetch(`${apiBase}api/tv/${item.id}`)
          .then((r) => r.json())
          .then((data) => ({
            id: item.id,
            nextEpisode: data.next_episode_to_air ?? null,
            lastEpisode: data.last_episode_to_air ?? null,
            numberOfSeasons: data.number_of_seasons ?? 1,
          }))
      )
    );
    const map = new Map<number, TVStatus>();
    results.forEach((r) => {
      if (r.status === "fulfilled") {
        const { id, ...status } = r.value;
        map.set(id, status);
      }
    });
    setTvStatuses(map);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadWatchlist();
    }, [loadWatchlist])
  );

  useEffect(() => {
    if (watchlist.length > 0) {
      checkAndScheduleUpcomingEpisodes().then(setUpcomingEpisodes);
    }
  }, [watchlist]);

  const handleRemove = useCallback(
    async (item: TMDBItem) => {
      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }
      const updated = await removeFromWatchlist(item.id);
      setWatchlist(updated);
    },
    []
  );

  const handleShareLink = async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setShareMenuVisible(false);
    const link = buildShareLink(watchlist);
    try {
      if (Platform.OS === "ios") {
        await Share.share({ url: link });
      } else {
        await Share.share({ message: `Check out my StreamWise watchlist!\n\n${link}` });
      }
    } catch {}
  };

  const handleShareText = async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setShareMenuVisible(false);
    const text = buildShareText(watchlist);
    try {
      await Share.share({
        message: text,
      });
    } catch {}
  };

  const handleShare = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setShareMenuVisible(!shareMenuVisible);
  };

  return (
    <View style={styles.container}>
      <View style={{ paddingTop: insets.top + webTopInset }}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Watchlist</Text>
            {watchlist.length > 0 && (
              <Text style={styles.count}>{watchlist.length} titles</Text>
            )}
          </View>
          {watchlist.length > 0 && (
            <Pressable
              onPress={handleShare}
              style={({ pressed }) => [
                styles.shareBtn,
                shareMenuVisible && styles.shareBtnActive,
                { opacity: pressed ? 0.7 : 1 },
              ]}
              hitSlop={8}
            >
              <Ionicons
                name="share-outline"
                size={20}
                color={shareMenuVisible ? "#FFF" : Colors.dark.textSecondary}
              />
            </Pressable>
          )}
        </View>

        {shareMenuVisible && (
          <View style={styles.shareMenu}>
            <Pressable
              onPress={handleShareLink}
              style={({ pressed }) => [styles.shareOption, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.shareOptionIcon}>
                <Ionicons name="link-outline" size={20} color={Colors.dark.tint} />
              </View>
              <View style={styles.shareOptionContent}>
                <Text style={styles.shareOptionTitle}>Share as Link</Text>
                <Text style={styles.shareOptionSubtext}>Visual page with posters and ratings</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.dark.textMuted} />
            </Pressable>
            <Pressable
              onPress={handleShareText}
              style={({ pressed }) => [styles.shareOption, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.shareOptionIcon}>
                <Ionicons name="document-text-outline" size={20} color={Colors.dark.accentGreen} />
              </View>
              <View style={styles.shareOptionContent}>
                <Text style={styles.shareOptionTitle}>Share as Text</Text>
                <Text style={styles.shareOptionSubtext}>Simple numbered list for messaging</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.dark.textMuted} />
            </Pressable>
          </View>
        )}
      </View>

      {watchlist.length === 0 ? (
        <View style={styles.centerState}>
          <Ionicons name="bookmark-outline" size={48} color={Colors.dark.textMuted} />
          <Text style={styles.emptyText}>Your watchlist is empty</Text>
          <Text style={styles.emptySubtext}>
            Save movies and shows to watch later
          </Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => `wl-${item.id}`}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.sectionCount}>{section.data.length}</Text>
            </View>
          )}
          renderItem={({ item }) => {
            const epInfo = upcomingEpisodes.find((e) => e.showId === item.id);
            const isTV = getMediaType(item) === "tv";
            const tvStatus = isTV ? tvStatuses.get(item.id) : undefined;
            const hasUpcoming = tvStatus?.nextEpisode
              ? new Date(tvStatus.nextEpisode.air_date) > now
              : false;
            const lastEp = tvStatus?.lastEpisode;
            return (
              <View style={styles.itemRow}>
                <View style={styles.itemContent}>
                  <SearchResultItem
                    item={item}
                    onPress={() => navigateToDetail(item)}
                  />
                  {isTV && tvStatus && !hasUpcoming && lastEp && !epInfo && (
                    <View style={styles.tvStatusWrap}>
                      <Text style={styles.tvStatusText}>
                        {formatAirDate(lastEp.air_date)}{"  "}Season {tvStatus.numberOfSeasons} Complete
                      </Text>
                    </View>
                  )}
                  {isTV && tvStatus && hasUpcoming && tvStatus.nextEpisode && (
                    <View style={styles.tvStatusWrap}>
                      <Text style={styles.tvStatusText}>
                        Next ep{" "}
                        {formatAirDate(tvStatus.nextEpisode.air_date)}
                        {"  "}
                        <Text style={styles.tvStatusAiring}>● Airing</Text>
                      </Text>
                    </View>
                  )}
                  {epInfo && (
                    <View style={styles.epBadgeWrap}>
                      <UpcomingEpisodeBanner
                        episode={epInfo}
                        compact
                        seasonComplete={
                          !hasUpcoming && tvStatus
                            ? `Season ${tvStatus.numberOfSeasons} Complete`
                            : undefined
                        }
                      />
                    </View>
                  )}
                </View>
                <Pressable
                  onPress={() => handleRemove(item)}
                  style={styles.removeBtn}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={18} color={Colors.dark.accentRed} />
                </Pressable>
              </View>
            );
          }}
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    color: Colors.dark.text,
    fontSize: 28,
    fontFamily: "Inter_700Bold",
  },
  count: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    marginTop: 2,
  },
  shareBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  shareBtnActive: {
    backgroundColor: Colors.dark.tint,
  },
  shareMenu: {
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 14,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: "hidden",
  },
  shareOption: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 14,
    gap: 12,
  },
  shareOptionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  shareOptionContent: {
    flex: 1,
  },
  shareOptionTitle: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  shareOptionSubtext: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  centerState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    paddingBottom: 80,
  },
  emptyText: {
    color: Colors.dark.textSecondary,
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  emptySubtext: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 6,
    backgroundColor: Colors.dark.background,
  },
  sectionTitle: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  sectionCount: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    marginTop: 2,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  itemContent: {
    flex: 1,
  },
  removeBtn: {
    paddingRight: 16,
    paddingLeft: 4,
  },
  epBadgeWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    marginTop: -4,
  },
  tvStatusWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    marginTop: -6,
  },
  tvStatusText: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  tvStatusAiring: {
    color: "#4CAF50",
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
});
