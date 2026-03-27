import { useState, useCallback, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  Pressable,
  TextInput,
  ActivityIndicator,
  ScrollView,
  Platform,
  Linking,
} from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { FontAwesome } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useQuery } from "@tanstack/react-query";
import Colors from "@/constants/colors";
import {
  Podcast,
  PodcastEpisode,
  PodcastInfo,
  searchPodcasts,
  getFeaturedPodcasts,
  getPodcastEpisodes,
  getPodcastInfo,
  formatDuration,
  PODCAST_CATEGORIES,
} from "@/lib/podcasts";

const webTopInset = Platform.OS === "web" ? 67 : 0;
const webBottomInset = Platform.OS === "web" ? 34 : 0;

function PodcastCard({ podcast, onPress }: { podcast: Podcast; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.podcastCard, { opacity: pressed ? 0.75 : 1 }]}>
      <Image source={{ uri: podcast.artwork }} style={styles.podcastArt} contentFit="cover" />
      <View style={styles.podcastInfo}>
        <Text style={styles.podcastName} numberOfLines={2}>{podcast.name}</Text>
        <Text style={styles.podcastArtist} numberOfLines={1}>{podcast.artist}</Text>
        <Text style={styles.podcastEpisodes}>{podcast.episodeCount} episodes</Text>
      </View>
    </Pressable>
  );
}

function openOnYouTube(query: string) {
  if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  Linking.openURL(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`);
}

function openOnSpotify(query: string) {
  if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  Linking.openURL(`https://open.spotify.com/search/${encodeURIComponent(query)}`);
}

function EpisodeRow({ episode, podcastName }: { episode: PodcastEpisode; podcastName: string }) {
  const date = episode.date ? new Date(episode.date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
  const duration = formatDuration(episode.durationMs);
  const searchQuery = `${episode.title} ${podcastName}`;

  return (
    <View style={styles.episodeRow}>
      <View style={styles.episodeInfo}>
        <Text style={styles.episodeTitle} numberOfLines={2}>{episode.title}</Text>
        <View style={styles.episodeMeta}>
          {date ? <Text style={styles.episodeMetaText}>{date}</Text> : null}
          {duration ? (
            <>
              <Text style={styles.episodeMetaDot}>·</Text>
              <Text style={styles.episodeMetaText}>{duration}</Text>
            </>
          ) : null}
        </View>
        {episode.description ? (
          <Text style={styles.episodeDesc} numberOfLines={2}>{episode.description}</Text>
        ) : null}
        <View style={styles.episodePlatformRow}>
          <Pressable
            onPress={() => openOnYouTube(searchQuery)}
            style={({ pressed }) => [styles.platformBtn, styles.youtubBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <FontAwesome name="youtube-play" size={14} color="#fff" />
            <Text style={styles.platformBtnText}>YouTube</Text>
          </Pressable>
          <Pressable
            onPress={() => openOnSpotify(searchQuery)}
            style={({ pressed }) => [styles.platformBtn, styles.spotifyBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <FontAwesome name="spotify" size={14} color="#fff" />
            <Text style={styles.platformBtnText}>Spotify</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function PodcastDetail({ podcast, onBack }: { podcast: Podcast; onBack: () => void }) {
  const [descExpanded, setDescExpanded] = useState(false);

  const { data: episodes, isLoading } = useQuery<PodcastEpisode[]>({
    queryKey: ["podcast-episodes", podcast.id],
    queryFn: () => getPodcastEpisodes(podcast.id),
    staleTime: 5 * 60 * 1000,
  });

  const { data: info } = useQuery<PodcastInfo>({
    queryKey: ["podcast-info", podcast.id],
    queryFn: () => getPodcastInfo(podcast.id),
    staleTime: 30 * 60 * 1000,
  });

  const insets = useSafeAreaInsets();
  const description = info?.description || "";
  const descPreview = description.length > 180 ? description.slice(0, 180).trimEnd() + "…" : description;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: Colors.dark.background }]}>
      <FlatList
        data={episodes || []}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={{ paddingBottom: insets.bottom + 20 + webBottomInset }}
        ListHeaderComponent={() => (
          <View>
            <View style={[styles.detailHeader, { paddingTop: insets.top + webTopInset + 8 }]}>
              <Pressable onPress={onBack} hitSlop={8} style={styles.backBtn}>
                <Ionicons name="chevron-back" size={24} color={Colors.dark.text} />
              </Pressable>
            </View>
            <View style={styles.detailHero}>
              <Image source={{ uri: podcast.artwork }} style={styles.detailArt} contentFit="cover" />
              <View style={styles.detailHeroInfo}>
                <Text style={styles.detailName}>{podcast.name}</Text>
                <Text style={styles.detailArtist}>{podcast.artist}</Text>
                <Text style={styles.detailGenre}>{podcast.genre} · {podcast.episodeCount} episodes</Text>
                <View style={styles.showPlatformRow}>
                  <Pressable
                    onPress={() => openOnYouTube(`${podcast.name} ${podcast.artist} podcast`)}
                    style={({ pressed }) => [styles.platformBtn, styles.youtubBtn, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <FontAwesome name="youtube-play" size={13} color="#fff" />
                    <Text style={styles.platformBtnText}>YouTube</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => openOnSpotify(`${podcast.name} ${podcast.artist}`)}
                    style={({ pressed }) => [styles.platformBtn, styles.spotifyBtn, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <FontAwesome name="spotify" size={13} color="#fff" />
                    <Text style={styles.platformBtnText}>Spotify</Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {description.length > 0 && (
              <View style={styles.descriptionBlock}>
                <Text style={styles.descriptionText}>
                  {descExpanded ? description : descPreview}
                </Text>
                {description.length > 180 && (
                  <Pressable onPress={() => setDescExpanded(!descExpanded)} hitSlop={8}>
                    <Text style={styles.descriptionToggle}>
                      {descExpanded ? "Show less" : "Read more"}
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            <View style={styles.divider} />
            <Text style={styles.episodesHeader}>Episodes</Text>
            {isLoading && (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={Colors.dark.tint} />
              </View>
            )}
            {!isLoading && (!episodes || episodes.length === 0) && (
              <Text style={styles.emptyText}>No episodes found</Text>
            )}
          </View>
        )}
        renderItem={({ item }) => <EpisodeRow episode={item} podcastName={podcast.name} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </View>
  );
}

export default function PodcastsScreen() {
  const insets = useSafeAreaInsets();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(PODCAST_CATEGORIES[0]);
  const [selectedPodcast, setSelectedPodcast] = useState<Podcast | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSearch = useCallback((text: string) => {
    setSearchQuery(text);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => setDebouncedQuery(text.trim()), 400);
  }, []);

  const { data: searchResults, isLoading: searching } = useQuery<Podcast[]>({
    queryKey: ["podcast-search", debouncedQuery],
    queryFn: () => searchPodcasts(debouncedQuery),
    enabled: debouncedQuery.length >= 2,
    staleTime: 2 * 60 * 1000,
  });

  const { data: featuredPodcasts, isLoading: featuredLoading } = useQuery<Podcast[]>({
    queryKey: ["podcast-featured", selectedCategory.query],
    queryFn: () => getFeaturedPodcasts(selectedCategory.query),
    staleTime: 10 * 60 * 1000,
  });

  if (selectedPodcast) {
    return <PodcastDetail podcast={selectedPodcast} onBack={() => setSelectedPodcast(null)} />;
  }

  const isSearching = debouncedQuery.length >= 2;
  const podcasts = isSearching ? (searchResults || []) : (featuredPodcasts || []);
  const loading = isSearching ? searching : featuredLoading;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + webTopInset }]}>
        <Text style={styles.headerTitle}>Podcasts</Text>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={16} color={Colors.dark.textMuted} style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search podcasts..."
            placeholderTextColor={Colors.dark.textMuted}
            value={searchQuery}
            onChangeText={handleSearch}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => { setSearchQuery(""); setDebouncedQuery(""); }} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={Colors.dark.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {!isSearching && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoriesRow}
          style={styles.categoriesScroll}
        >
          {PODCAST_CATEGORIES.map((cat) => (
            <Pressable
              key={cat.label}
              onPress={() => {
                if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setSelectedCategory(cat);
              }}
              style={[styles.categoryChip, selectedCategory.label === cat.label && styles.categoryChipActive]}
            >
              <Text style={[styles.categoryChipText, selectedCategory.label === cat.label && styles.categoryChipTextActive]}>
                {cat.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={Colors.dark.tint} />
        </View>
      ) : podcasts.length === 0 && isSearching ? (
        <View style={styles.emptyWrap}>
          <Ionicons name="mic-outline" size={48} color={Colors.dark.textMuted} />
          <Text style={styles.emptyText}>No podcasts found for "{debouncedQuery}"</Text>
        </View>
      ) : (
        <FlatList
          data={podcasts}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <PodcastCard
              podcast={item}
              onPress={() => {
                if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setSelectedPodcast(item);
              }}
            />
          )}
          contentContainerStyle={{ paddingBottom: insets.bottom + 20 + webBottomInset }}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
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
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
    backgroundColor: Colors.dark.background,
  },
  headerTitle: {
    color: Colors.dark.text,
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    marginBottom: 12,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surface,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  searchInput: {
    flex: 1,
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  categoriesScroll: {
    flexGrow: 0,
    flexShrink: 0,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  categoriesRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1.5,
    borderColor: "#3A3A50",
  },
  categoryChipActive: {
    backgroundColor: Colors.dark.tint,
    borderColor: Colors.dark.tint,
  },
  categoryChipText: {
    color: "#D0D0E8",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  categoryChipTextActive: {
    color: "#FFF",
    fontFamily: "Inter_600SemiBold",
  },
  loadingWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyWrap: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 32,
  },
  emptyText: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
  podcastCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 14,
  },
  podcastArt: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: Colors.dark.surface,
  },
  podcastInfo: {
    flex: 1,
    gap: 3,
  },
  podcastName: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
  },
  podcastArtist: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  podcastEpisodes: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  separator: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginHorizontal: 16,
  },
  detailHeader: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.dark.surface,
    justifyContent: "center",
    alignItems: "center",
  },
  detailHero: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 14,
  },
  detailArt: {
    width: 110,
    height: 110,
    borderRadius: 14,
    backgroundColor: Colors.dark.surface,
  },
  detailHeroInfo: {
    flex: 1,
    gap: 4,
    paddingTop: 4,
  },
  detailName: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    lineHeight: 24,
  },
  detailArtist: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  detailGenre: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginHorizontal: 16,
  },
  descriptionBlock: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 4,
  },
  descriptionText: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
  },
  descriptionToggle: {
    color: Colors.dark.tint,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    marginTop: 6,
  },
  episodesHeader: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 8,
  },
  episodeRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  episodeIconWrap: {
    paddingTop: 2,
  },
  episodeInfo: {
    flex: 1,
    gap: 4,
  },
  episodeTitle: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
  },
  episodeMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  episodeMetaText: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  episodeMetaDot: {
    color: Colors.dark.textMuted,
    fontSize: 12,
  },
  episodeDesc: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
  episodePlatformRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  showPlatformRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  platformBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  youtubBtn: {
    backgroundColor: "#CC0000",
  },
  spotifyBtn: {
    backgroundColor: "#1DB954",
  },
  platformBtnText: {
    color: "#fff",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
});
