import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  ActivityIndicator,
  Platform,
  ScrollView,
  ImageSourcePropType,
  LayoutAnimation,
  UIManager,
} from "react-native";

if (Platform.OS === "android" && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { TMDBItem, getMediaType, getTitle, getYear, getPosterUrl, getRatingColor } from "@/lib/types";
import { SearchResultItem } from "@/components/SearchResultItem";
import { useFilterContext } from "@/lib/filter-context";
import Colors from "@/constants/colors";
import { useTrackSearch } from "@/hooks/useTrackSearch";
import { trackEvent } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";
import { getHiddenKeys } from "@/lib/preferences";
import { shouldFilterHiddenTitle, isExactTitleSearch } from "@/lib/hidden-filter";

interface SuggestedActor {
  id: number;
  name: string;
  profile_path: string | null;
  popularity: number;
}

const genreImages: Record<string, ImageSourcePropType> = {
  action: require("@/assets/images/genres/action.png"),
  comedy: require("@/assets/images/genres/comedy.png"),
  horror: require("@/assets/images/genres/horror.png"),
  scifi: require("@/assets/images/genres/scifi.png"),
  drama: require("@/assets/images/genres/drama.png"),
  romance: require("@/assets/images/genres/romance.png"),
  thriller: require("@/assets/images/genres/thriller.png"),
  documentary: require("@/assets/images/genres/documentary.png"),
  animation: require("@/assets/images/genres/animation.png"),
  anime: require("@/assets/images/genres/anime.png"),
  crime: require("@/assets/images/genres/crime.png"),
  fantasy: require("@/assets/images/genres/fantasy.png"),
  war: require("@/assets/images/genres/war.png"),
  family: require("@/assets/images/genres/family.png"),
  mystery: require("@/assets/images/genres/mystery.png"),
  western: require("@/assets/images/genres/western.png"),
  history: require("@/assets/images/genres/history.png"),
};

const BROWSE_GENRES: { id: number; name: string; imageKey: string; color: string; mediaType: "movie" | "tv"; extraParams?: string }[] = [
  { id: 28, name: "Action", imageKey: "action", color: "#EF4444", mediaType: "movie" },
  { id: 35, name: "Comedy", imageKey: "comedy", color: "#F59E0B", mediaType: "movie" },
  { id: 27, name: "Horror", imageKey: "horror", color: "#8B5CF6", mediaType: "movie" },
  { id: 878, name: "Sci-Fi", imageKey: "scifi", color: "#3B82F6", mediaType: "movie" },
  { id: 18, name: "Drama", imageKey: "drama", color: "#EC4899", mediaType: "movie" },
  { id: 10749, name: "Romance", imageKey: "romance", color: "#F43F5E", mediaType: "movie" },
  { id: 53, name: "Thriller", imageKey: "thriller", color: "#6366F1", mediaType: "movie" },
  { id: 99, name: "Documentary", imageKey: "documentary", color: "#10B981", mediaType: "movie" },
  { id: 16, name: "Animation", imageKey: "animation", color: "#F97316", mediaType: "movie" },
  { id: 16, name: "Anime", imageKey: "anime", color: "#E11D48", mediaType: "movie", extraParams: "with_origin_country=JP" },
  { id: 80, name: "Crime", imageKey: "crime", color: "#64748B", mediaType: "movie" },
  { id: 14, name: "Fantasy", imageKey: "fantasy", color: "#A855F7", mediaType: "movie" },
  { id: 10752, name: "War", imageKey: "war", color: "#78716C", mediaType: "movie" },
  { id: 10751, name: "Family", imageKey: "family", color: "#06B6D4", mediaType: "movie" },
  { id: 9648, name: "Mystery", imageKey: "mystery", color: "#0EA5E9", mediaType: "movie" },
  { id: 37, name: "Western", imageKey: "western", color: "#D97706", mediaType: "movie" },
  { id: 36, name: "History", imageKey: "history", color: "#92400E", mediaType: "movie" },
];

function navigateToDetail(item: TMDBItem) {
  const type = getMediaType(item);
  router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(item.id) } });
}

function GenreGrid() {
  const [expanded, setExpanded] = useState(false);

  const toggle = useCallback(() => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setExpanded((prev) => !prev);
  }, []);

  return (
    <View style={styles.genreSection}>
      <Pressable onPress={toggle} style={styles.genreSectionHeader}>
        <Text style={styles.genreSectionTitle}>Browse by Genre</Text>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={20}
          color={Colors.dark.textSecondary}
        />
      </Pressable>
      {expanded && (
        <View style={styles.genreGrid}>
          {BROWSE_GENRES.map((genre) => (
            <Pressable
              key={genre.imageKey}
              onPress={() =>
                router.push({
                  pathname: "/genre",
                  params: { genreId: String(genre.id), genreName: genre.name, mediaType: genre.mediaType, ...(genre.extraParams ? { extraParams: genre.extraParams } : {}) },
                })
              }
              style={({ pressed }) => [
                styles.genreCard,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <View style={[styles.genreIconWrap, { backgroundColor: genre.color + "15" }]}>
                <Image
                  source={genreImages[genre.imageKey]}
                  style={styles.genreImage}
                  contentFit="contain"
                />
              </View>
              <Text style={styles.genreCardName} numberOfLines={1}>{genre.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default function SearchScreen() {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<TextInput>(null);
  const isFocused = useIsFocused();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [debounceTimer, setDebounceTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  const [hiddenKeySet, setHiddenKeySet] = useState<Set<string>>(new Set());
  const webTopInset = Platform.OS === "web" ? 67 : 0;

  useEffect(() => {
    if (isFocused && inputRef.current) {
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isFocused]);

  useEffect(() => {
    if (isFocused) {
      getHiddenKeys().then(setHiddenKeySet);
    }
  }, [isFocused]);

  const handleSearch = useCallback(
    (text: string) => {
      setQuery(text);
      if (debounceTimer) clearTimeout(debounceTimer);
      const timer = setTimeout(() => {
        setDebouncedQuery(text.trim());
      }, 400);
      setDebounceTimer(timer);
    },
    [debounceTimer]
  );

  const clearSearch = useCallback(() => {
    setQuery("");
    setDebouncedQuery("");
    router.navigate("/(tabs)");
  }, []);

  const { applyActorFilter } = useFilterContext();

  const { data, isLoading } = useQuery<{ results: TMDBItem[]; suggested_actors?: SuggestedActor[] }>({
    queryKey: ["/api/search", `?q=${encodeURIComponent(debouncedQuery)}`],
    enabled: debouncedQuery.length > 1,
  });

  const { data: trendingData } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/trending"],
  });

  const results = useMemo(() => {
    return (data?.results || []).filter((item) => {
      if (item.media_type !== "movie" && item.media_type !== "tv") return false;
      const itemTitle = (item as any).title || (item as any).name || "";
      if (isExactTitleSearch(debouncedQuery, itemTitle)) return true;
      return !shouldFilterHiddenTitle(item.id, item.media_type ?? "movie", hiddenKeySet, "search_browse");
    });
  }, [data, debouncedQuery, hiddenKeySet]);

  const suggestedActors = data?.suggested_actors || [];

  const handleActorFilter = useCallback((actor: SuggestedActor) => {
    applyActorFilter({ id: actor.id, name: actor.name });
    setQuery("");
    setDebouncedQuery("");
    router.navigate("/(tabs)");
  }, [applyActorFilter]);

  const trendingItems = useMemo(
    () => (trendingData?.results || [])
      .filter((item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "movie", hiddenKeySet, "home_feed"))
      .slice(0, 6),
    [trendingData, hiddenKeySet]
  );
  const isSearching = debouncedQuery.length > 1;

  const { trackResultTap } = useTrackSearch({ query, debouncedQuery, results, isLoading });

  return (
    <View style={styles.container}>
      <View style={[styles.searchHeader, { paddingTop: insets.top + webTopInset + 8 }]}>
        <View style={styles.searchBarWrap}>
          <Ionicons name="search" size={20} color={Colors.dark.textMuted} />
          <TextInput
            ref={inputRef}
            style={styles.searchInput}
            placeholder="What do you want to watch?"
            placeholderTextColor={Colors.dark.textMuted}
            value={query}
            onChangeText={handleSearch}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            testID="search-input"
          />
          {query.length > 0 && (
            <Pressable onPress={clearSearch} hitSlop={8}>
              <Ionicons name="close-circle" size={20} color={Colors.dark.textMuted} />
            </Pressable>
          )}
        </View>
      </View>

      {isLoading && isSearching ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.dark.tint} />
        </View>
      ) : isSearching && results.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="film-outline" size={40} color={Colors.dark.textMuted} />
          <Text style={styles.emptyTitle}>No results found</Text>
          <Text style={styles.emptySubtext}>Try a different title or check the spelling</Text>
        </View>
      ) : isSearching ? (
        <FlatList
          key="search-list"
          data={results}
          keyExtractor={(item) => `search-${item.id}-${item.media_type}`}
          ListHeaderComponent={suggestedActors.length > 0 ? (
            <View style={styles.actorSuggestionWrap}>
              {suggestedActors.map((actor) => (
                <Pressable
                  key={actor.id}
                  onPress={() => handleActorFilter(actor)}
                  style={({ pressed }) => [styles.actorSuggestion, { opacity: pressed ? 0.7 : 1 }]}
                >
                  {actor.profile_path ? (
                    <Image
                      source={{ uri: `https://image.tmdb.org/t/p/w185${actor.profile_path}` }}
                      style={styles.actorAvatar}
                      contentFit="cover"
                    />
                  ) : (
                    <View style={[styles.actorAvatar, styles.actorAvatarPlaceholder]}>
                      <Ionicons name="person" size={14} color={Colors.dark.textMuted} />
                    </View>
                  )}
                  <View style={styles.actorSuggestionText}>
                    <Text style={styles.actorSuggestionLabel}>See all by</Text>
                    <Text style={styles.actorSuggestionName} numberOfLines={1}>{actor.name}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={Colors.dark.textMuted} />
                </Pressable>
              ))}
            </View>
          ) : null}
          renderItem={({ item, index }) => (
            <SearchResultItem item={item} onPress={() => { trackResultTap(item, index + 1); navigateToDetail(item); }} />
          )}
          contentContainerStyle={{ paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          scrollEnabled={results.length > 0}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        />
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ paddingBottom: 100 }}
        >
          <GenreGrid />

          <View style={styles.trendingHeader}>
            <Text style={styles.trendingTitle}>Trending Now</Text>
            <Text style={styles.trendingSubtext}>Popular movies and shows this week</Text>
          </View>
          <View style={styles.trendingGrid}>
            {trendingItems.map((item) => (
              <Pressable
                key={`trend-${item.id}`}
                onPress={() => {
                  trackEvent(EVENTS.RECOMMENDATION_TAPPED, {
                    title_id: item.id,
                    title_name: item.title ?? item.name,
                    media_type: item.media_type as "movie" | "tv",
                    source_context: "home_trending",
                  });
                  navigateToDetail(item);
                }}
                style={({ pressed }) => [styles.trendingCard, { opacity: pressed ? 0.7 : 1 }]}
              >
                {getPosterUrl(item.poster_path, "w342") ? (
                  <Image
                    source={{ uri: getPosterUrl(item.poster_path, "w342")! }}
                    style={styles.trendingPoster}
                    contentFit="cover"
                    transition={200}
                  />
                ) : (
                  <View style={[styles.trendingPoster, styles.trendingPlaceholder]}>
                    <Ionicons name="film-outline" size={24} color={Colors.dark.textMuted} />
                  </View>
                )}
                <Text style={styles.trendingCardTitle} numberOfLines={2}>
                  {getTitle(item)}
                </Text>
                <View style={styles.trendingMeta}>
                  <Text style={styles.trendingType}>
                    {getMediaType(item) === "movie" ? "Movie" : "TV"}
                  </Text>
                  {item.vote_average > 0 && (
                    <View style={styles.trendingRating}>
                      <Ionicons name="star" size={10} color={getRatingColor(item.vote_average)} />
                      <Text style={[styles.trendingRatingText, { color: getRatingColor(item.vote_average) }]}>
                        {item.vote_average.toFixed(1)}
                      </Text>
                    </View>
                  )}
                </View>
              </Pressable>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  searchHeader: {
    backgroundColor: Colors.dark.background,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.dark.border,
  },
  searchBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    color: Colors.dark.text,
    fontSize: 17,
    fontFamily: "Inter_400Regular",
    height: 48,
  },
  loadingState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  emptyState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    paddingBottom: 80,
  },
  emptyTitle: {
    color: Colors.dark.textSecondary,
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
  },
  emptySubtext: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  actorSuggestionWrap: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
  },
  actorSuggestion: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surface,
    borderRadius: 12,
    padding: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: Colors.dark.tint,
  },
  actorAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  actorAvatarPlaceholder: {
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  actorSuggestionText: {
    flex: 1,
  },
  actorSuggestionLabel: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  actorSuggestionName: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  genreSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
  },
  genreSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  genreSectionTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  genreGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 14,
  },
  genreCard: {
    width: "22.5%",
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
  },
  genreIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  genreImage: {
    width: 52,
    height: 52,
  },
  genreCardName: {
    color: Colors.dark.textSecondary,
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  trendingHeader: {
    paddingHorizontal: 16,
    paddingTop: 24,
    paddingBottom: 14,
  },
  trendingTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  trendingSubtext: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 4,
  },
  trendingGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
  },
  trendingCard: {
    width: "33.33%",
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  trendingPoster: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: 10,
    backgroundColor: Colors.dark.surface,
  },
  trendingPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
  },
  trendingCardTitle: {
    color: Colors.dark.text,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    marginTop: 6,
    lineHeight: 16,
  },
  trendingMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  trendingType: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  trendingRating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  trendingRatingText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
});
