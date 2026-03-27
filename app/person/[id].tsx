import { useMemo, useState } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  FlatList,
  Pressable,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { TMDBItem, getMediaType, getRatingColor } from "@/lib/types";
import { PosterCard } from "@/components/PosterCard";
import { PosterShimmer } from "@/components/Shimmer";
import Colors from "@/constants/colors";

interface PersonDetail {
  id: number;
  name: string;
  biography: string;
  birthday: string | null;
  deathday: string | null;
  place_of_birth: string | null;
  profile_path: string | null;
  known_for_department: string;
  also_known_as: string[];
}

interface CreditItem extends TMDBItem {
  media_type: string;
  character?: string;
  vote_count: number;
}

function navigateToDetail(item: TMDBItem) {
  const type = getMediaType(item);
  router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(item.id) } });
}

function HorizontalList({
  items,
  isLoading,
  size = "medium",
}: {
  items: TMDBItem[];
  isLoading: boolean;
  size?: "small" | "medium" | "large";
}) {
  if (isLoading) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
        {[0, 1, 2, 3].map((i) => <PosterShimmer key={i} size={size} />)}
      </ScrollView>
    );
  }

  if (items.length === 0) return null;

  return (
    <FlatList
      data={items}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      keyExtractor={(item) => `credit-${item.id}`}
      renderItem={({ item }) => (
        <PosterCard
          item={item}
          onPress={() => navigateToDetail(item)}
          size={size}
        />
      )}
      scrollEnabled={items.length > 0}
    />
  );
}

function BiographySection({ biography, isTablet }: { biography: string; isTablet: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = biography.length > 300;

  return (
    <View style={[styles.section, isTablet && { maxWidth: 700, alignSelf: "center" as const, width: "100%" as any }]}>
      <Text style={styles.sectionTitle}>Biography</Text>
      <Text style={styles.bioText} numberOfLines={expanded ? undefined : 8}>{biography}</Text>
      {isLong && (
        <Pressable onPress={() => setExpanded((prev) => !prev)} hitSlop={8}>
          <Text style={styles.readMoreText}>{expanded ? "Read Less" : "Read More"}</Text>
        </Pressable>
      )}
    </View>
  );
}

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isTablet = screenWidth >= 768;
  const webTopInset = Platform.OS === "web" ? 67 : 0;

  const { data: person, isLoading: personLoading } = useQuery<PersonDetail>({
    queryKey: [`/api/person/${id}`],
    enabled: !!id,
  });

  const { data: credits, isLoading: creditsLoading } = useQuery<{ cast: CreditItem[] }>({
    queryKey: ["/api/person", id, "credits"],
    enabled: !!id,
  });

  const topRated = useMemo(() => {
    if (!credits?.cast) return [];
    const items = credits.cast
      .filter((c) => c.poster_path && c.vote_average >= 7 && c.vote_count > 50)
      .sort((a, b) => b.vote_average - a.vote_average);
    const seen = new Set<number>();
    const unique: TMDBItem[] = [];
    for (const item of items) {
      if (!seen.has(item.id)) { seen.add(item.id); unique.push(item); }
    }
    return unique.slice(0, 20);
  }, [credits]);

  const movies = useMemo(() => {
    if (!credits?.cast) return [];
    const items = credits.cast
      .filter((c) => c.media_type === "movie" && c.poster_path)
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const seen = new Set<number>();
    const unique: TMDBItem[] = [];
    for (const m of items) {
      if (!seen.has(m.id)) { seen.add(m.id); unique.push(m); }
    }
    return unique;
  }, [credits]);

  const tvShows = useMemo(() => {
    if (!credits?.cast) return [];
    const items = credits.cast
      .filter((c) => c.media_type === "tv" && c.poster_path)
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const seen = new Set<number>();
    const unique: TMDBItem[] = [];
    for (const s of items) {
      if (!seen.has(s.id)) { seen.add(s.id); unique.push(s); }
    }
    return unique;
  }, [credits]);

  if (personLoading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={Colors.dark.tint} />
      </View>
    );
  }

  if (!person) {
    return (
      <View style={[styles.container, styles.center]}>
        <Ionicons name="alert-circle-outline" size={48} color={Colors.dark.accentRed} />
        <Text style={styles.errorText}>Failed to load person</Text>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/")} style={styles.retryBtn}>
          <Text style={styles.retryText}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const profileUrl = person.profile_path
    ? `https://image.tmdb.org/t/p/w342${person.profile_path}`
    : null;

  const age = person.birthday
    ? Math.floor(
        (new Date(person.deathday || Date.now()).getTime() - new Date(person.birthday).getTime()) /
          (365.25 * 24 * 60 * 60 * 1000)
      )
    : null;

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        <View style={[styles.heroSection, { paddingTop: insets.top + webTopInset }]}>
          <Pressable
            onPress={() => router.canGoBack() ? router.back() : router.replace("/")}
            style={[styles.backBtn, { top: insets.top + webTopInset + 8 }]}
            hitSlop={12}
          >
            <Ionicons name="chevron-back" size={24} color="#FFF" />
          </Pressable>

          <View style={[styles.profileRow, isTablet && { maxWidth: 700, alignSelf: "center" as const }]}>
            {profileUrl ? (
              <Image source={{ uri: profileUrl }} style={styles.profileImg} contentFit="cover" transition={300} />
            ) : (
              <View style={[styles.profileImg, styles.profilePlaceholder]}>
                <Ionicons name="person" size={40} color={Colors.dark.textMuted} />
              </View>
            )}
            <View style={styles.profileInfo}>
              <Text style={styles.personName} numberOfLines={2}>{person.name}</Text>
              <Text style={styles.department}>{person.known_for_department}</Text>
              {person.birthday && (
                <View style={styles.metaItem}>
                  <Ionicons name="calendar-outline" size={13} color={Colors.dark.textMuted} />
                  <Text style={styles.metaText}>
                    {new Date(person.birthday).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    {age != null ? ` (${age}${person.deathday ? ", deceased" : ""})` : ""}
                  </Text>
                </View>
              )}
              {person.place_of_birth && (
                <View style={styles.metaItem}>
                  <Ionicons name="location-outline" size={13} color={Colors.dark.textMuted} />
                  <Text style={styles.metaText} numberOfLines={2}>{person.place_of_birth}</Text>
                </View>
              )}
              <View style={styles.statsRow}>
                <View style={styles.statBadge}>
                  <Text style={styles.statNum}>{movies.length}</Text>
                  <Text style={styles.statLabel}>Movies</Text>
                </View>
                <View style={styles.statBadge}>
                  <Text style={styles.statNum}>{tvShows.length}</Text>
                  <Text style={styles.statLabel}>TV Shows</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {person.biography ? (
          <BiographySection biography={person.biography} isTablet={isTablet} />
        ) : null}

        {topRated.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Top Rated</Text>
            <HorizontalList items={topRated} isLoading={creditsLoading} />
          </View>
        )}

        {movies.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Movies</Text>
            <HorizontalList items={movies} isLoading={creditsLoading} />
          </View>
        )}

        {tvShows.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>TV Shows</Text>
            <HorizontalList items={tvShows} isLoading={creditsLoading} size="small" />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  center: {
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
  },
  errorText: {
    color: Colors.dark.textSecondary,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  retryBtn: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: Colors.dark.tint,
    borderRadius: 8,
  },
  retryText: {
    color: "#FFF",
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  heroSection: {
    backgroundColor: Colors.dark.surface,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  backBtn: {
    position: "absolute",
    left: 16,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  profileRow: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingTop: 48,
    gap: 16,
  },
  profileImg: {
    width: 100,
    height: 130,
    borderRadius: 16,
  },
  profilePlaceholder: {
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  profileInfo: {
    flex: 1,
    justifyContent: "center",
    gap: 3,
  },
  personName: {
    color: Colors.dark.text,
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    lineHeight: 28,
  },
  department: {
    color: Colors.dark.tint,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 4,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  metaText: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    flex: 1,
  },
  statsRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  statBadge: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  statNum: {
    color: Colors.dark.text,
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  statLabel: {
    color: Colors.dark.textMuted,
    fontSize: 10,
    fontFamily: "Inter_500Medium",
  },
  section: {
    marginTop: 24,
  },
  sectionTitle: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  bioText: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
    paddingHorizontal: 16,
  },
  readMoreText: {
    color: Colors.dark.tint,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    paddingHorizontal: 16,
    marginTop: 8,
  },
});
