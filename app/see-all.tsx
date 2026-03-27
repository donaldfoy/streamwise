import { useState, useMemo, useCallback, useEffect } from "react";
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
import { GENRE_LIST, YearPicker, YEAR_MIN, YEAR_MAX } from "@/components/FilterModal";
import { getApiUrl } from "@/lib/query-client";
import { getHiddenKeys, getEnglishOnly, getBlockedGenres } from "@/lib/preferences";
import { shouldFilterHiddenTitle } from "@/lib/hidden-filter";
import Colors from "@/constants/colors";

function navigateToDetail(item: TMDBItem) {
  const type = getMediaType(item);
  router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(item.id) } });
}

export default function SeeAllScreen() {
  const insets = useSafeAreaInsets();
  const { title, endpoint } = useLocalSearchParams<{ title: string; endpoint: string }>();
  const webTopInset = Platform.OS === "web" ? 67 : 0;

  const [hiddenKeySet, setHiddenKeySet] = useState<Set<string>>(new Set());
  const [englishOnly, setEnglishOnly] = useState(false);
  const [blockedGenreSet, setBlockedGenreSet] = useState<Set<number>>(new Set());
  const [filterVisible, setFilterVisible] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState<Set<number>>(new Set());
  const [pendingGenres, setPendingGenres] = useState<Set<number>>(new Set());
  const [minRating, setMinRating] = useState(0);
  const [pendingMinRating, setPendingMinRating] = useState(0);
  const [yearFrom, setYearFrom] = useState(YEAR_MIN);
  const [yearTo, setYearTo] = useState(YEAR_MAX);
  const [pendingYearFrom, setPendingYearFrom] = useState(YEAR_MIN);
  const [pendingYearTo, setPendingYearTo] = useState(YEAR_MAX);

  useEffect(() => {
    getHiddenKeys().then(setHiddenKeySet);
    getEnglishOnly().then(setEnglishOnly);
    getBlockedGenres().then((ids) => setBlockedGenreSet(new Set(ids)));
  }, []);

  const {
    data,
    isLoading,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery<{ results: TMDBItem[]; total_pages?: number; page?: number }>({
    queryKey: ["see-all", endpoint],
    enabled: !!endpoint,
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const baseUrl = getApiUrl();
      const separator = endpoint!.includes("?") ? "&" : "?";
      const url = new URL(`${endpoint}${separator}page=${pageParam}`, baseUrl);
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    getNextPageParam: (lastPage, allPages) => {
      const currentPage = allPages.length;
      const totalPages = lastPage.total_pages || 1;
      if (currentPage < totalPages && currentPage < 20) {
        return currentPage + 1;
      }
      return undefined;
    },
  });

  const allItems = useMemo(() => {
    if (!data?.pages) return [];
    const seen = new Set<string>();
    const items: TMDBItem[] = [];
    for (const page of data.pages) {
      for (const item of page.results || []) {
        if (item.media_type === "movie" || item.media_type === "tv" || item.poster_path) {
          const key = `${item.id}-${getMediaType(item)}`;
          if (!seen.has(key)) {
            seen.add(key);
            items.push(item);
          }
        }
      }
    }
    return items;
  }, [data]);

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
    let filtered = allItems.filter(
      (item) =>
        !shouldFilterHiddenTitle(item.id, getMediaType(item), hiddenKeySet, "home_feed") &&
        (!englishOnly || !item.original_language || item.original_language === "en") &&
        (blockedGenreSet.size === 0 || !(item.genre_ids ?? []).some((g) => blockedGenreSet.has(g)))
    );
    if (selectedGenres.size > 0) {
      filtered = filtered.filter((item) => {
        const gids: number[] = (item as any).genre_ids || [];
        return gids.some((gid) => selectedGenres.has(gid));
      });
    }
    if (minRating > 0) {
      filtered = filtered.filter((item) => item.vote_average >= minRating);
    }
    if (yearFrom > YEAR_MIN || yearTo < YEAR_MAX) {
      filtered = filtered.filter((item) => {
        const dateStr = (item as any).release_date || (item as any).first_air_date || "";
        if (!dateStr) return false;
        const itemYear = parseInt(dateStr.substring(0, 4));
        if (isNaN(itemYear)) return false;
        if (yearFrom > YEAR_MIN && itemYear < yearFrom) return false;
        if (yearTo < YEAR_MAX && itemYear > yearTo) return false;
        return true;
      });
    }
    return filtered;
  }, [allItems, selectedGenres, minRating, yearFrom, yearTo, hiddenKeySet, englishOnly, blockedGenreSet]);

  const filtersActive = selectedGenres.size > 0 || minRating > 0 || yearFrom > YEAR_MIN || yearTo < YEAR_MAX;

  const openFilter = () => {
    setPendingGenres(new Set(selectedGenres));
    setPendingMinRating(minRating);
    setPendingYearFrom(yearFrom);
    setPendingYearTo(yearTo);
    setFilterVisible(true);
  };

  const togglePendingGenre = (gid: number) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setPendingGenres((prev) => {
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
    setSelectedGenres(new Set(pendingGenres));
    setMinRating(pendingMinRating);
    setYearFrom(pendingYearFrom);
    setYearTo(pendingYearTo);
    setFilterVisible(false);
  };

  const clearFilter = () => {
    setPendingGenres(new Set());
    setPendingMinRating(0);
    setPendingYearFrom(YEAR_MIN);
    setPendingYearTo(YEAR_MAX);
  };

  const ratingOptions = [0, 5, 6, 7, 8, 9];

  const filterSummary = useMemo(() => {
    const parts: string[] = [];
    if (selectedGenres.size > 0) {
      parts.push(`${selectedGenres.size} genre${selectedGenres.size > 1 ? "s" : ""}`);
    }
    if (minRating > 0) {
      parts.push(`${minRating}+ rating`);
    }
    if (yearFrom > YEAR_MIN && yearTo < YEAR_MAX) {
      parts.push(`${yearFrom}–${yearTo}`);
    } else if (yearFrom > YEAR_MIN) {
      parts.push(`From ${yearFrom}`);
    } else if (yearTo < YEAR_MAX) {
      parts.push(`Up to ${yearTo}`);
    }
    return parts.join(" · ");
  }, [selectedGenres, minRating, yearFrom, yearTo]);

  const handleEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const renderFooter = () => {
    if (!isFetchingNextPage) return null;
    return (
      <View style={styles.footerLoader}>
        <ActivityIndicator size="small" color={Colors.dark.tint} />
        <Text style={styles.footerText}>Loading more...</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + webTopInset + 8 }]}>
        <View style={styles.headerTopRow}>
          <Pressable
            onPress={() => router.canGoBack() ? router.back() : router.replace("/")}
            style={({ pressed }) => [styles.backBtn, { opacity: pressed ? 0.7 : 1 }]}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={24} color={Colors.dark.text} />
            <Text style={styles.backText}>Home</Text>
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
        <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
        {filtersActive && (
          <Text style={styles.headerSubtext}>{filterSummary}</Text>
        )}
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
              onPress={() => { setSelectedGenres(new Set()); setMinRating(0); setYearFrom(YEAR_MIN); setYearTo(YEAR_MAX); }}
              style={({ pressed }) => [styles.clearAllBtn, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={styles.clearAllText}>Clear Filters</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => `seeall-${item.id}-${getMediaType(item)}`}
          numColumns={3}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigateToDetail(item)}
              style={({ pressed }) => [styles.card, { opacity: pressed ? 0.7 : 1 }]}
            >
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
              <Text style={styles.modalTitle}>Filter Results</Text>
              <Pressable onPress={() => setFilterVisible(false)} hitSlop={8}>
                <Ionicons name="close" size={24} color={Colors.dark.text} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.filterScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={styles.filterLabel}>Minimum Rating</Text>
              <View style={styles.ratingRow}>
                {ratingOptions.map((r) => (
                  <Pressable
                    key={r}
                    onPress={() => {
                      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setPendingMinRating(r);
                    }}
                    style={[
                      styles.ratingChip,
                      pendingMinRating === r && styles.ratingChipActive,
                    ]}
                  >
                    {r > 0 && <Ionicons name="star" size={12} color={pendingMinRating === r ? Colors.dark.accent : Colors.dark.textMuted} />}
                    <Text style={[
                      styles.ratingChipText,
                      pendingMinRating === r && styles.ratingChipTextActive,
                    ]}>
                      {r === 0 ? "Any" : `${r}+`}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.filterLabel}>Release Year</Text>
              <View style={styles.yearPickerRow}>
                <YearPicker
                  label="From"
                  value={pendingYearFrom}
                  onChange={(y) => setPendingYearFrom(y)}
                />
                <View style={styles.yearPickerDash}>
                  <Text style={styles.yearPickerDashText}>—</Text>
                </View>
                <YearPicker
                  label="To"
                  value={pendingYearTo}
                  onChange={(y) => setPendingYearTo(y)}
                />
              </View>

              {presentGenres.length > 0 && (
                <>
                  <Text style={styles.filterLabel}>Genres</Text>
                  <Text style={styles.filterSubtext}>
                    {pendingGenres.size === 0 ? "Show all genres" : `Showing ${pendingGenres.size} genre${pendingGenres.size > 1 ? "s" : ""}`}
                  </Text>
                  <View style={styles.genreGrid}>
                    {presentGenres.map((g) => {
                      const isSelected = pendingGenres.has(g.id);
                      return (
                        <Pressable
                          key={g.id}
                          onPress={() => togglePendingGenre(g.id)}
                          style={[
                            styles.genreChip,
                            isSelected && styles.genreChipActive,
                          ]}
                        >
                          <Ionicons
                            name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                            size={16}
                            color={isSelected ? Colors.dark.tint : Colors.dark.textMuted}
                          />
                          <Text style={[
                            styles.genreChipText,
                            isSelected && styles.genreChipTextActive,
                          ]}>
                            {g.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )}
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
                <Text style={styles.modalApplyText}>Apply Filters</Text>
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
    fontSize: 26,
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
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    paddingVertical: 20,
  },
  footerText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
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
  filterScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  filterLabel: {
    color: Colors.dark.text,
    fontSize: 16,
    fontFamily: "Inter_700Bold",
    marginBottom: 10,
    marginTop: 4,
  },
  filterSubtext: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
    marginTop: -6,
  },
  ratingRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
  },
  ratingChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  ratingChipActive: {
    borderColor: Colors.dark.accent,
    backgroundColor: "rgba(245, 158, 11, 0.1)",
  },
  ratingChipText: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  ratingChipTextActive: {
    color: Colors.dark.accent,
  },
  yearPickerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 0,
    marginBottom: 20,
  },
  yearPickerDash: {
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 108,
    width: 30,
  },
  yearPickerDashText: {
    color: Colors.dark.textMuted,
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
  },
  genreGrid: {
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
    borderColor: Colors.dark.tint,
    backgroundColor: "rgba(99, 102, 241, 0.1)",
  },
  genreChipText: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  genreChipTextActive: {
    color: Colors.dark.text,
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
