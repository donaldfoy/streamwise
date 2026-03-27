import { useState, useCallback, useRef, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Image,
  Platform,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { getApiUrl } from "@/lib/query-client";
import Colors from "@/constants/colors";

export interface ActorFilter {
  id: number;
  name: string;
  profile_path: string | null;
}

export interface Filters {
  minRating: number;
  genreIds: number[];
  actor: ActorFilter | null;
  yearFrom: number;
  yearTo: number;
}

const YEAR_MIN = 1900;
const YEAR_MAX = new Date().getFullYear() + 2;

export const DEFAULT_FILTERS: Filters = {
  minRating: 0,
  genreIds: [],
  actor: null,
  yearFrom: YEAR_MIN,
  yearTo: YEAR_MAX,
};

export const GENRE_LIST = [
  { id: 28, name: "Action" },
  { id: 12, name: "Adventure" },
  { id: 16, name: "Animation" },
  { id: 35, name: "Comedy" },
  { id: 80, name: "Crime" },
  { id: 99, name: "Documentary" },
  { id: 18, name: "Drama" },
  { id: 10751, name: "Family" },
  { id: 14, name: "Fantasy" },
  { id: 36, name: "History" },
  { id: 27, name: "Horror" },
  { id: 10402, name: "Music" },
  { id: 9648, name: "Mystery" },
  { id: 10749, name: "Romance" },
  { id: 878, name: "Sci-Fi" },
  { id: 53, name: "Thriller" },
  { id: 10752, name: "War" },
  { id: 37, name: "Western" },
  { id: 10759, name: "Action & Adventure" },
  { id: 10762, name: "Kids" },
  { id: 10763, name: "News" },
  { id: 10764, name: "Reality" },
  { id: 10765, name: "Sci-Fi & Fantasy" },
  { id: 10766, name: "Soap" },
  { id: 10767, name: "Talk" },
  { id: 10768, name: "War & Politics" },
];

const RATING_OPTIONS = [
  { label: "All", value: 0 },
  { label: "5+", value: 5 },
  { label: "6+", value: 6 },
  { label: "7+", value: 7 },
  { label: "8+", value: 8 },
  { label: "9+", value: 9 },
];

interface PersonResult {
  id: number;
  name: string;
  profile_path: string | null;
  known_for_department: string;
  popularity: number;
  known_for?: { title?: string; name?: string }[];
}

const ITEM_HEIGHT = 40;
const VISIBLE_ITEMS = 5;
const PICKER_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;

const YEAR_LIST: number[] = [];
for (let y = YEAR_MIN; y <= YEAR_MAX; y++) {
  YEAR_LIST.push(y);
}

export { YEAR_MIN, YEAR_MAX };

export function YearPicker({ value, onChange, label }: { value: number; onChange: (y: number) => void; label: string }) {
  const scrollRef = useRef<ScrollView>(null);
  const mounted = useRef(false);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => {
    mounted.current = true;
    const idx = Math.max(0, value - YEAR_MIN);
    setTimeout(() => {
      if (mounted.current && scrollRef.current) {
        scrollRef.current.scrollTo({ y: idx * ITEM_HEIGHT, animated: false });
      }
    }, 50);
    return () => { mounted.current = false; };
  }, []);

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetY = e.nativeEvent.contentOffset.y;
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => {
      const index = Math.round(offsetY / ITEM_HEIGHT);
      const clamped = Math.max(0, Math.min(YEAR_LIST.length - 1, index));
      const year = YEAR_LIST[clamped];

      if (scrollRef.current) {
        scrollRef.current.scrollTo({ y: clamped * ITEM_HEIGHT, animated: true });
      }

      if (year !== valueRef.current) {
        if (Platform.OS !== "web") {
          Haptics.selectionAsync();
        }
        onChange(year);
      }
    }, 120);
  }, [onChange]);

  const selectYear = useCallback((year: number) => {
    const idx = year - YEAR_MIN;
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ y: idx * ITEM_HEIGHT, animated: true });
    }
    if (Platform.OS !== "web") {
      Haptics.selectionAsync();
    }
    onChange(year);
  }, [onChange]);

  return (
    <View style={pickerStyles.container}>
      <Text style={pickerStyles.label}>{label}</Text>
      <View style={pickerStyles.wheel}>
        <View style={pickerStyles.selectedOverlay} pointerEvents="none" />
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          nestedScrollEnabled
          onScroll={handleScroll}
          scrollEventThrottle={16}
          contentContainerStyle={{
            paddingVertical: ITEM_HEIGHT * 2,
          }}
          style={{ height: PICKER_HEIGHT }}
        >
          {YEAR_LIST.map((year) => (
            <Pressable
              key={year}
              onPress={() => selectYear(year)}
              style={pickerStyles.item}
            >
              <Text style={[
                pickerStyles.itemText,
                year === value && pickerStyles.itemTextSelected,
              ]}>{year}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const pickerStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
  },
  label: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase" as const,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  wheel: {
    height: PICKER_HEIGHT,
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    width: "100%",
  },
  selectedOverlay: {
    position: "absolute",
    top: ITEM_HEIGHT * 2,
    left: 0,
    right: 0,
    height: ITEM_HEIGHT,
    backgroundColor: "rgba(99, 102, 241, 0.15)",
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.dark.tint,
    zIndex: 1,
  },
  item: {
    height: ITEM_HEIGHT,
    justifyContent: "center",
    alignItems: "center",
  },
  itemText: {
    color: Colors.dark.textMuted,
    fontSize: 18,
    fontFamily: "Inter_500Medium",
  },
  itemTextSelected: {
    color: Colors.dark.text,
    fontFamily: "Inter_700Bold",
  },
});

interface FilterModalProps {
  visible: boolean;
  onClose: () => void;
  filters: Filters;
  onApply: (filters: Filters) => void;
}

export function FilterModal({ visible, onClose, filters, onApply }: FilterModalProps) {
  const insets = useSafeAreaInsets();
  const [localFilters, setLocalFilters] = useState<Filters>(filters);
  const [actorQuery, setActorQuery] = useState("");
  const [actorResults, setActorResults] = useState<PersonResult[]>([]);
  const [actorSearching, setActorSearching] = useState(false);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleOpen = useCallback(() => {
    setLocalFilters(filters);
    setActorQuery("");
    setActorResults([]);
  }, [filters]);

  useEffect(() => {
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!actorQuery.trim() || actorQuery.trim().length < 2) {
      setActorResults([]);
      setActorSearching(false);
      return;
    }
    setActorSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      try {
        const baseUrl = getApiUrl();
        const url = new URL("/api/search/person", baseUrl);
        url.searchParams.set("q", actorQuery.trim());
        const res = await fetch(url.toString());
        const data = await res.json();
        const acting = (data.results || [])
          .filter((p: PersonResult) => p.known_for_department === "Acting")
          .slice(0, 8);
        setActorResults(acting);
      } catch {
        setActorResults([]);
      } finally {
        setActorSearching(false);
      }
    }, 350);
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, [actorQuery]);

  const toggleGenre = useCallback((id: number) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setLocalFilters((prev) => ({
      ...prev,
      genreIds: prev.genreIds.includes(id)
        ? prev.genreIds.filter((g) => g !== id)
        : [...prev.genreIds, id],
    }));
  }, []);

  const setRating = useCallback((val: number) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setLocalFilters((prev) => ({ ...prev, minRating: val }));
  }, []);

  const selectActor = useCallback((person: PersonResult) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setLocalFilters((prev) => ({
      ...prev,
      actor: { id: person.id, name: person.name, profile_path: person.profile_path },
    }));
    setActorQuery("");
    setActorResults([]);
  }, []);

  const clearActor = useCallback(() => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setLocalFilters((prev) => ({ ...prev, actor: null }));
  }, []);

  const handleApply = useCallback(() => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onApply(localFilters);
    onClose();
  }, [localFilters, onApply, onClose]);

  const handleReset = useCallback(() => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const reset = { ...DEFAULT_FILTERS };
    setLocalFilters(reset);
    onApply(reset);
    onClose();
  }, [onApply, onClose]);

  const yearFilterActive = localFilters.yearFrom > YEAR_MIN || localFilters.yearTo < YEAR_MAX;

  const hasActiveFilters =
    localFilters.minRating > 0 || localFilters.genreIds.length > 0 || localFilters.actor !== null || yearFilterActive;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      onShow={handleOpen}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <Text style={styles.headerTitle}>Filters</Text>
            {hasActiveFilters && (
              <Pressable onPress={handleReset} hitSlop={8}>
                <Text style={styles.resetText}>Reset</Text>
              </Pressable>
            )}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.sectionLabel}>Actor</Text>
            {localFilters.actor ? (
              <View style={styles.selectedActorRow}>
                {localFilters.actor.profile_path ? (
                  <Image
                    source={{ uri: `https://image.tmdb.org/t/p/w92${localFilters.actor.profile_path}` }}
                    style={styles.selectedActorImg}
                  />
                ) : (
                  <View style={[styles.selectedActorImg, styles.actorPlaceholder]}>
                    <Ionicons name="person" size={16} color={Colors.dark.textMuted} />
                  </View>
                )}
                <Text style={styles.selectedActorName} numberOfLines={1}>
                  {localFilters.actor.name}
                </Text>
                <Pressable onPress={clearActor} hitSlop={8} style={styles.actorRemoveBtn}>
                  <Ionicons name="close-circle" size={20} color={Colors.dark.textMuted} />
                </Pressable>
              </View>
            ) : (
              <View>
                <View style={styles.searchInputRow}>
                  <Ionicons name="search" size={16} color={Colors.dark.textMuted} style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search for an actor..."
                    placeholderTextColor={Colors.dark.textMuted}
                    value={actorQuery}
                    onChangeText={setActorQuery}
                    autoCapitalize="words"
                    autoCorrect={false}
                  />
                  {actorSearching && <ActivityIndicator size="small" color={Colors.dark.tint} />}
                </View>
                {actorResults.length > 0 && (
                  <View style={styles.actorResultsList}>
                    {actorResults.map((person) => {
                      const knownFor = person.known_for
                        ?.map((k) => k.title || k.name)
                        .filter(Boolean)
                        .slice(0, 2)
                        .join(", ");
                      return (
                        <Pressable
                          key={person.id}
                          onPress={() => selectActor(person)}
                          style={({ pressed }) => [
                            styles.actorResultItem,
                            { opacity: pressed ? 0.7 : 1 },
                          ]}
                        >
                          {person.profile_path ? (
                            <Image
                              source={{ uri: `https://image.tmdb.org/t/p/w92${person.profile_path}` }}
                              style={styles.actorResultImg}
                            />
                          ) : (
                            <View style={[styles.actorResultImg, styles.actorPlaceholder]}>
                              <Ionicons name="person" size={14} color={Colors.dark.textMuted} />
                            </View>
                          )}
                          <View style={styles.actorResultInfo}>
                            <Text style={styles.actorResultName} numberOfLines={1}>
                              {person.name}
                            </Text>
                            {knownFor ? (
                              <Text style={styles.actorResultKnown} numberOfLines={1}>
                                {knownFor}
                              </Text>
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            <Text style={[styles.sectionLabel, { marginTop: 24 }]}>Minimum Rating</Text>
            <View style={styles.ratingRow}>
              {RATING_OPTIONS.map((opt) => {
                const isActive = localFilters.minRating === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setRating(opt.value)}
                    style={[
                      styles.ratingChip,
                      isActive && styles.ratingChipActive,
                    ]}
                  >
                    {opt.value > 0 && (
                      <Ionicons
                        name="star"
                        size={12}
                        color={isActive ? "#FFF" : Colors.dark.accent}
                        style={{ marginRight: 3 }}
                      />
                    )}
                    <Text
                      style={[
                        styles.ratingChipText,
                        isActive && styles.ratingChipTextActive,
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionLabel, { marginTop: 24 }]}>Release Year</Text>
            <View style={styles.yearPickerRow}>
              <YearPicker
                label="From"
                value={localFilters.yearFrom}
                onChange={(y) => setLocalFilters((prev) => ({ ...prev, yearFrom: y }))}
              />
              <View style={styles.yearPickerDash}>
                <Text style={styles.yearPickerDashText}>—</Text>
              </View>
              <YearPicker
                label="To"
                value={localFilters.yearTo}
                onChange={(y) => setLocalFilters((prev) => ({ ...prev, yearTo: y }))}
              />
            </View>

            <Text style={[styles.sectionLabel, { marginTop: 24 }]}>Genres</Text>
            <View style={styles.genreGrid}>
              {GENRE_LIST.map((genre) => {
                const isActive = localFilters.genreIds.includes(genre.id);
                return (
                  <Pressable
                    key={genre.id}
                    onPress={() => toggleGenre(genre.id)}
                    style={[
                      styles.genreChip,
                      isActive && styles.genreChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.genreChipText,
                        isActive && styles.genreChipTextActive,
                      ]}
                    >
                      {genre.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.cancelBtn,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleApply}
              style={({ pressed }) => [
                styles.applyBtn,
                { opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
              ]}
            >
              <Ionicons name="checkmark" size={18} color="#FFF" />
              <Text style={styles.applyBtnText}>Apply Filters</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function hasFilters(filters: Filters): boolean {
  return filters.minRating > 0 || filters.genreIds.length > 0 || filters.actor !== null ||
    filters.yearFrom > YEAR_MIN || filters.yearTo < YEAR_MAX;
}

export function applyFilters(
  items: TMDBItemLike[],
  filters: Filters,
  actorCreditIds?: Set<number>,
): TMDBItemLike[] {
  let filtered = items;
  if (filters.minRating > 0) {
    filtered = filtered.filter((i) => i.vote_average >= filters.minRating);
  }
  if (filters.genreIds.length > 0) {
    filtered = filtered.filter((i) =>
      i.genre_ids?.some((gid: number) => filters.genreIds.includes(gid))
    );
  }
  if (filters.actor && actorCreditIds && actorCreditIds.size > 0) {
    filtered = filtered.filter((i) => actorCreditIds.has(i.id));
  }
  if (filters.yearFrom > YEAR_MIN || filters.yearTo < YEAR_MAX) {
    filtered = filtered.filter((i) => {
      const dateStr = i.release_date || i.first_air_date || "";
      if (!dateStr) return false;
      const itemYear = parseInt(dateStr.substring(0, 4));
      if (isNaN(itemYear)) return false;
      if (filters.yearFrom > YEAR_MIN && itemYear < filters.yearFrom) return false;
      if (filters.yearTo < YEAR_MAX && itemYear > filters.yearTo) return false;
      return true;
    });
  }
  return filtered;
}

type TMDBItemLike = {
  id: number;
  vote_average: number;
  genre_ids?: number[];
  release_date?: string;
  first_air_date?: string;
  [key: string]: any;
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.dark.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "85%",
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.dark.border,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  headerTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  resetText: {
    color: Colors.dark.accentRed,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  sectionLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase" as const,
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  searchInputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: {
    flex: 1,
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_500Medium",
  },
  actorResultsList: {
    marginTop: 6,
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: "hidden",
  },
  actorResultItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  actorResultImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.dark.border,
    marginRight: 10,
  },
  actorPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
  },
  actorResultInfo: {
    flex: 1,
  },
  actorResultName: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  actorResultKnown: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  selectedActorRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.tint,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  selectedActorImg: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.dark.border,
    marginRight: 10,
  },
  selectedActorName: {
    flex: 1,
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  actorRemoveBtn: {
    padding: 4,
  },
  ratingRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  ratingChip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  ratingChipActive: {
    backgroundColor: Colors.dark.tint,
    borderColor: Colors.dark.tint,
  },
  ratingChipText: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  ratingChipTextActive: {
    color: "#FFF",
  },
  yearPickerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 0,
  },
  yearPickerDash: {
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 28 + ITEM_HEIGHT * 2,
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
  },
  genreChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  genreChipActive: {
    backgroundColor: Colors.dark.tint,
    borderColor: Colors.dark.tint,
  },
  genreChipText: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  genreChipTextActive: {
    color: "#FFF",
  },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.dark.border,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelBtnText: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  applyBtn: {
    flex: 2,
    flexDirection: "row",
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: Colors.dark.tint,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  applyBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
