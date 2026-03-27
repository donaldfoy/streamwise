import { useState, useMemo, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  Pressable,
  Platform,
  ActivityIndicator,
  Modal,
  ScrollView,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import { TMDBItem, getTitle, getYear, getPosterUrl, getRatingColor, getMediaType } from "@/lib/types";
import { GENRE_LIST } from "@/components/FilterModal";
import { getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";

type SortOption = "rating" | "year" | "alpha";

const SORT_OPTIONS: { value: SortOption; label: string; icon: string }[] = [
  { value: "rating", label: "Rating", icon: "star-outline" },
  { value: "year", label: "Year", icon: "calendar-outline" },
  { value: "alpha", label: "A-Z", icon: "text-outline" },
];

function getSortParam(sort: SortOption, isMovie: boolean): string {
  switch (sort) {
    case "rating": return "vote_average.desc";
    case "year": return isMovie ? "primary_release_date.desc" : "first_air_date.desc";
    case "alpha": return isMovie ? "original_title.asc" : "name.asc";
  }
}

const SORT_LABELS: Record<SortOption, string> = {
  rating: "Rating",
  year: "Year",
  alpha: "A-Z",
};

function navigateToDetail(item: TMDBItem) {
  const type = getMediaType(item);
  router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(item.id) } });
}

export default function GenreScreen() {
  const insets = useSafeAreaInsets();
  const { genreId, genreName, mediaType, extraParams } = useLocalSearchParams<{
    genreId: string;
    genreName: string;
    mediaType: string;
    extraParams?: string;
  }>();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const isMovie = mediaType === "movie";
  const discoverType = isMovie ? "movie" : "tv";

  const [filterVisible, setFilterVisible] = useState(false);
  const [excludedGenres, setExcludedGenres] = useState<Set<number>>(new Set());
  const [pendingExcluded, setPendingExcluded] = useState<Set<number>>(new Set());
  const [sortBy, setSortBy] = useState<SortOption>("rating");
  const [pendingSortBy, setPendingSortBy] = useState<SortOption>("rating");

  const sortParam = getSortParam(sortBy, isMovie);
  const voteCountMin = sortBy === "rating" ? "&vote_count.gte=5000" : "";

  const streamingParams = `with_genres=${genreId}&sort_by=${sortParam}${voteCountMin}&with_watch_monetization_types=flatrate|free|ads&watch_region=US${extraParams ? `&${extraParams}` : ""}`;

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery<{ results: TMDBItem[]; page: number; total_pages: number }>({
    queryKey: [`/api/discover/${discoverType}`, streamingParams],
    queryFn: async ({ pageParam }) => {
      const url = new URL(`/api/discover/${discoverType}?${streamingParams}&page=${pageParam}`, getApiUrl());
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      if (lastPage.page < lastPage.total_pages) return lastPage.page + 1;
      return undefined;
    },
  });

  const allItems = useMemo(() => {
    if (!data) return [];
    const seen = new Set<number>();
    const items: TMDBItem[] = [];
    for (const page of data.pages) {
      for (const item of page.results) {
        if (!seen.has(item.id) && item.poster_path) {
          seen.add(item.id);
          items.push({ ...item, media_type: discoverType } as TMDBItem);
        }
      }
    }
    return items;
  }, [data, discoverType]);

  const presentGenreIds = useMemo(() => {
    const ids = new Set<number>();
    for (const item of allItems) {
      for (const gid of (item as any).genre_ids || []) {
        ids.add(gid);
      }
    }
    return ids;
  }, [allItems]);

  const presentGenres = useMemo(() => {
    return GENRE_LIST
      .filter((g) => presentGenreIds.has(g.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [presentGenreIds]);

  const items = useMemo(() => {
    if (excludedGenres.size === 0) return allItems;
    return allItems.filter((item) => {
      const gids: number[] = (item as any).genre_ids || [];
      return !gids.some((gid) => excludedGenres.has(gid));
    });
  }, [allItems, excludedGenres]);

  const filtersActive = excludedGenres.size > 0 || sortBy !== "rating";
  const typeLabel = isMovie ? "Movies" : "Shows";

  const openFilter = () => {
    setPendingExcluded(new Set(excludedGenres));
    setPendingSortBy(sortBy);
    setFilterVisible(true);
  };

  const togglePendingGenre = (gid: number) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setPendingExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(gid)) {
        next.delete(gid);
      } else {
        next.add(gid);
      }
      return next;
    });
  };

  const applyFilter = () => {
    setExcludedGenres(new Set(pendingExcluded));
    setSortBy(pendingSortBy);
    setFilterVisible(false);
  };

  const clearFilter = () => {
    setPendingExcluded(new Set());
    setPendingSortBy("rating");
  };

  const handleEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderFooter = useCallback(() => {
    if (!isFetchingNextPage) return null;
    return (
      <View style={styles.footerLoader}>
        <ActivityIndicator size="small" color={Colors.dark.tint} />
      </View>
    );
  }, [isFetchingNextPage]);

  const subTextParts: string[] = ["Available to stream", `Sorted by ${SORT_LABELS[sortBy]}`];
  if (excludedGenres.size > 0) {
    subTextParts.push(`${excludedGenres.size} genre${excludedGenres.size > 1 ? "s" : ""} excluded`);
  }

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + webTopInset + 8 }]}>
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={() => router.back()}
            style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.7 : 1 }]}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={24} color={Colors.dark.text} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>
          <Pressable
            onPress={openFilter}
            style={({ pressed }) => [
              styles.filterBtn,
              filtersActive && styles.filterBtnActive,
              { opacity: pressed ? 0.7 : 1 },
            ]}
            hitSlop={8}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={filtersActive ? "#FFF" : Colors.dark.textSecondary}
            />
            {filtersActive && <View style={styles.filterDot} />}
          </Pressable>
        </View>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {genreName} {typeLabel}
        </Text>
        <Text style={styles.headerSubtext}>{subTextParts.join(" · ")}</Text>
      </View>

      {isLoading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="large" color={Colors.dark.tint} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.loadingState}>
          <Ionicons name="film-outline" size={40} color={Colors.dark.textMuted} />
          <Text style={styles.emptyText}>No results match your filters</Text>
          {filtersActive && (
            <Pressable
              onPress={() => { setExcludedGenres(new Set()); setSortBy("rating"); }}
              style={({ pressed }) => [styles.clearAllBtn, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.clearAllText}>Clear Filters</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item, index) => `genre-${item.id}-${index}`}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => navigateToDetail(item)}
              style={({ pressed }) => [styles.card, { opacity: pressed ? 0.7 : 1 }]}
            >
              <View style={styles.posterWrap}>
                {getPosterUrl(item.poster_path, "w342") ? (
                  <Image
                    source={{ uri: getPosterUrl(item.poster_path, "w342")! }}
                    style={styles.poster}
                    contentFit="cover"
                    transition={200}
                  />
                ) : (
                  <View style={[styles.poster, styles.posterPlaceholder]}>
                    <Ionicons name="film-outline" size={24} color={Colors.dark.textMuted} />
                  </View>
                )}
                <View style={styles.rankBadge}>
                  <Text style={styles.rankText}>{index + 1}</Text>
                </View>
              </View>
              <Text style={styles.cardTitle} numberOfLines={2}>{getTitle(item)}</Text>
              <View style={styles.cardMeta}>
                {getYear(item) ? (
                  <Text style={styles.cardYear}>{getYear(item)}</Text>
                ) : null}
                {item.vote_average > 0 && (
                  <View style={styles.cardRating}>
                    <Ionicons name="star" size={10} color={getRatingColor(item.vote_average)} />
                    <Text style={[styles.cardRatingText, { color: getRatingColor(item.vote_average) }]}>
                      {item.vote_average.toFixed(1)}
                    </Text>
                  </View>
                )}
              </View>
            </Pressable>
          )}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.5}
          ListFooterComponent={renderFooter}
        />
      )}

      <Modal visible={filterVisible} animationType="slide" transparent onRequestClose={() => setFilterVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setFilterVisible(false)}>
          <Pressable style={[styles.modalContent, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Filters</Text>
              <Pressable onPress={() => setFilterVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color={Colors.dark.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.genreScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.sectionHeading}>Sort By</Text>
              <View style={styles.sortRow}>
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = pendingSortBy === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => {
                        if (Platform.OS !== "web") {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        }
                        setPendingSortBy(opt.value);
                      }}
                      style={[styles.sortChip, isSelected && styles.sortChipSelected]}
                    >
                      <Ionicons
                        name={opt.icon as any}
                        size={15}
                        color={isSelected ? "#FFF" : Colors.dark.textSecondary}
                      />
                      <Text style={[styles.sortChipText, isSelected && styles.sortChipTextSelected]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.divider} />

              <Text style={styles.sectionHeading}>Filter Genres</Text>
              <Text style={styles.modalSubtext}>Uncheck genres to exclude them from results</Text>
              <View style={styles.genreFilterGrid}>
                {presentGenres.map((g) => {
                  const isExcluded = pendingExcluded.has(g.id);
                  const isPrimary = String(g.id) === genreId;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => {
                        if (!isPrimary) togglePendingGenre(g.id);
                      }}
                      style={[
                        styles.genreChip,
                        !isExcluded && styles.genreChipActive,
                        isExcluded && styles.genreChipExcluded,
                        isPrimary && styles.genreChipPrimary,
                      ]}
                    >
                      <Ionicons
                        name={isExcluded ? "close-circle" : "checkmark-circle"}
                        size={16}
                        color={isPrimary ? Colors.dark.tint : isExcluded ? Colors.dark.textMuted : Colors.dark.accentGreen}
                      />
                      <Text style={[
                        styles.genreChipText,
                        isExcluded && styles.genreChipTextExcluded,
                      ]}>
                        {g.name}
                      </Text>
                      {isPrimary && (
                        <Text style={styles.primaryLabel}>primary</Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable
                onPress={clearFilter}
                style={({ pressed }) => [styles.modalClearBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.modalClearText}>Reset</Text>
              </Pressable>
              <Pressable
                onPress={applyFilter}
                style={({ pressed }) => [styles.modalApplyBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.modalApplyText}>Apply</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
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
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.dark.border,
    gap: 4,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  backBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  backText: {
    color: Colors.dark.text,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
  },
  filterBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  filterBtnActive: {
    backgroundColor: Colors.dark.tint,
  },
  filterDot: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.dark.accent,
  },
  headerTitle: {
    color: Colors.dark.text,
    fontSize: 24,
    fontFamily: "Inter_700Bold",
  },
  headerSubtext: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  loadingState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  emptyText: {
    color: Colors.dark.textMuted,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
  },
  clearAllBtn: {
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.dark.tint,
  },
  clearAllText: {
    color: "#FFF",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  gridRow: {
    paddingHorizontal: 12,
    gap: 10,
  },
  card: {
    flex: 1,
    maxWidth: "33.33%",
    marginBottom: 18,
    paddingHorizontal: 4,
  },
  posterWrap: {
    position: "relative",
  },
  poster: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: 10,
    backgroundColor: Colors.dark.surface,
  },
  posterPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
  },
  rankBadge: {
    position: "absolute",
    top: 4,
    left: 4,
    backgroundColor: "rgba(0,0,0,0.75)",
    borderRadius: 10,
    minWidth: 22,
    height: 22,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 5,
  },
  rankText: {
    color: Colors.dark.text,
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
  cardTitle: {
    color: Colors.dark.text,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    marginTop: 6,
    lineHeight: 16,
  },
  cardMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 3,
  },
  cardYear: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  cardRating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  cardRatingText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  footerLoader: {
    paddingVertical: 24,
    alignItems: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  modalContent: {
    backgroundColor: Colors.dark.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "85%",
  },
  modalHandle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.dark.border,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  modalTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  genreScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  sectionHeading: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 12,
  },
  sortRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 4,
    flexWrap: "wrap",
  },
  sortChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  sortChipSelected: {
    backgroundColor: Colors.dark.tint,
    borderColor: Colors.dark.tint,
  },
  sortChipText: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  sortChipTextSelected: {
    color: "#FFF",
    fontFamily: "Inter_600SemiBold",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: Colors.dark.border,
    marginVertical: 20,
  },
  modalSubtext: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 16,
  },
  genreFilterGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingBottom: 20,
  },
  genreChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  genreChipActive: {
    borderColor: Colors.dark.accentGreen,
    backgroundColor: "rgba(16, 185, 129, 0.1)",
  },
  genreChipExcluded: {
    borderColor: Colors.dark.border,
    backgroundColor: Colors.dark.surface,
    opacity: 0.6,
  },
  genreChipPrimary: {
    borderColor: Colors.dark.tint,
    backgroundColor: "rgba(99, 102, 241, 0.15)",
    opacity: 1,
  },
  genreChipText: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  genreChipTextExcluded: {
    color: Colors.dark.textMuted,
    textDecorationLine: "line-through",
  },
  primaryLabel: {
    color: Colors.dark.tint,
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    textTransform: "uppercase",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
  },
  modalClearBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  modalClearText: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  modalApplyBtn: {
    flex: 2,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.dark.tint,
    alignItems: "center",
    justifyContent: "center",
  },
  modalApplyText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
