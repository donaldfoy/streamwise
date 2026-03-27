import { useCallback, useState, useMemo, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  ScrollView,
  RefreshControl,
  Pressable,
  Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { TMDBItem, getMediaType } from "@/lib/types";
import { PosterCard } from "@/components/PosterCard";
import { HeroCard } from "@/components/HeroCard";
import { DailyPickCard, DailyPickItem } from "@/components/DailyPickCard";
import { SectionHeader } from "@/components/SectionHeader";
import { PosterShimmer, HeroShimmer } from "@/components/Shimmer";
import {
  FilterModal,
  Filters,
  DEFAULT_FILTERS,
  hasFilters,
  applyFilters,
  GENRE_LIST,
} from "@/components/FilterModal";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLikedIds, getDislikedList, getHiddenList, getBlockedGenres, getEnglishOnly, getPreferredEras, getContentTypeBias, ContentTypeBias } from "@/lib/preferences";
import type { PreferenceItem } from "@/lib/preferences";
import { getWatchlist } from "@/lib/watchlist";
import { getWatchedList } from "@/lib/watched";
import { apiRequest, getApiUrl } from "@/lib/query-client";
import { shouldFilterHiddenTitle, makeTitleKey } from "@/lib/hidden-filter";
import { useFilterContext } from "@/lib/filter-context";
import { getSelectedServices, getProviderParamString } from "@/lib/streaming-services";
import { getFriends, Friend } from "@/lib/friends";
import { Image } from "expo-image";
import Colors from "@/constants/colors";

function navigateToDetail(item: TMDBItem) {
  const type = getMediaType(item);
  router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(item.id) } });
}

function HeroSection({ items, isLoading }: { items: TMDBItem[]; isLoading: boolean }) {
  if (isLoading) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16 }}>
        {[0, 1].map((i) => <HeroShimmer key={i} />)}
      </ScrollView>
    );
  }

  if (items.length === 0) {
    return (
      <View style={styles.emptyRow}>
        <Text style={styles.emptyText}>No matches for current filters</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={items.slice(0, 5)}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      keyExtractor={(item) => `hero-${item.id}`}
      renderItem={({ item, index }) => (
        <HeroCard item={item} onPress={() => navigateToDetail(item)} index={index} />
      )}
      scrollEnabled={items.length > 0}
    />
  );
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

  if (items.length === 0) {
    return (
      <View style={styles.emptyRow}>
        <Text style={styles.emptyText}>No matches for current filters</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={items}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 16 }}
      keyExtractor={(item) => `poster-${item.id}`}
      renderItem={({ item, index }) => (
        <PosterCard
          item={item}
          onPress={() => navigateToDetail(item)}
          size={size}
          index={index}
        />
      )}
      scrollEnabled={items.length > 0}
    />
  );
}

interface ActorCredit extends TMDBItem {
  media_type: string;
  character?: string;
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { setApplyActorFilter } = useFilterContext();
  const webTopInset = Platform.OS === "web" ? 67 : 0;

  const [filterVisible, setFilterVisible] = useState(false);
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const filtersActive = hasFilters(filters);

  const [dailyPick, setDailyPick] = useState<DailyPickItem | null>(null);
  const [droppingTodayPick, setDroppingTodayPick] = useState<DailyPickItem | null>(null);

  const [likedItems, setLikedItems] = useState<{ id: number; mediaType: string }[]>([]);
  const [dislikedItems, setDislikedItems] = useState<{ id: number; mediaType: string }[]>([]);
  const [hiddenKeySet, setHiddenKeySet] = useState<Set<string>>(new Set());
  const [hiddenItemsList, setHiddenItemsList] = useState<PreferenceItem[]>([]);
  const [myProviders, setMyProviders] = useState<number[]>([]);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [watchlistItems, setWatchlistItems] = useState<{ id: number; mediaType: string }[]>([]);
  const [watchedSignals, setWatchedSignals] = useState<{ id: number; mediaType: string; rating: number }[]>([]);
  const [notificationList, setNotificationList] = useState<{ id: number }[]>([]);
  const [watchlistAddedToday, setWatchlistAddedToday] = useState<any[]>([]);
  const [blockedGenres, setBlockedGenres] = useState<number[]>([]);
  const [englishOnly, setEnglishOnly] = useState(false);
  const [preferredErasExplicit, setPreferredErasExplicit] = useState<string[]>([]);
  const [contentTypeBiasPref, setContentTypeBiasPref] = useState<ContentTypeBias>("balanced");

  useEffect(() => {
    setApplyActorFilter((actor) => {
      setFilters((prev) => ({ ...prev, actor: { id: actor.id, name: actor.name } }));
    });
  }, [setApplyActorFilter]);

  useFocusEffect(
    useCallback(() => {
      const today = new Date().toISOString().slice(0, 10);
      getLikedIds().then(setLikedItems);
      getDislikedList().then(setDislikedItems);
      getHiddenList().then((list) => {
        setHiddenItemsList(list);
        setHiddenKeySet(new Set(list.map((h) => `${h.mediaType}-${h.id}`)));
      });
      getSelectedServices().then(setMyProviders);
      getFriends().then(setFriends);
      getWatchlist().then((list) => {
        setWatchlistItems(list.map((i) => ({ id: i.id, mediaType: i.media_type ?? (i as any).mediaType ?? "movie" })));
        const added = list
          .filter((i) => (i as any).addedAt === today && (i.media_type === "movie" || (i as any).mediaType === "movie"))
          .map((i) => ({
            id: i.id,
            mediaType: "movie",
            title: i.title ?? i.name ?? "",
            posterPath: i.poster_path ?? "",
            voteAverage: i.vote_average ?? 0,
            voteCount: i.vote_count ?? 0,
            popularity: i.popularity ?? 0,
            releaseDate: i.release_date ?? i.first_air_date ?? "",
            overview: i.overview ?? "",
          }));
        setWatchlistAddedToday(added);

        const dropping = list
          .filter((i) => i.release_date === today || (i as any).first_air_date === today)
          .sort((a, b) => (b.vote_average ?? 0) - (a.vote_average ?? 0));
        if (dropping.length > 0) {
          const item = dropping[0];
          const mediaType: "movie" | "tv" =
            (item.media_type as "movie" | "tv") ??
            ((item as any).mediaType as "movie" | "tv") ??
            (item.release_date ? "movie" : "tv");
          setDroppingTodayPick({
            id: item.id,
            mediaType,
            title: item.title ?? item.name ?? "",
            posterPath: item.poster_path ?? "",
            backdropPath: (item as any).backdrop_path ?? "",
            voteAverage: item.vote_average ?? 0,
            releaseDate: item.release_date ?? (item as any).first_air_date ?? "",
            overview: item.overview ?? "",
            explanation: "On your watchlist — available today",
            droppingToday: true,
          });
        } else {
          setDroppingTodayPick(null);
        }
      });
      getWatchedList().then((list) =>
        setWatchedSignals(list.map((w) => ({ id: w.item.id, mediaType: w.mediaType, rating: w.rating })))
      );
      getBlockedGenres().then(setBlockedGenres);
      getEnglishOnly().then(setEnglishOnly);
      getPreferredEras().then(setPreferredErasExplicit);
      getContentTypeBias().then(setContentTypeBiasPref);
      AsyncStorage.getItem("streamwise_episode_notifs").then((raw) => {
        const ids: number[] = raw ? JSON.parse(raw) : [];
        setNotificationList(ids.map((id) => ({ id })));
      });
    }, [])
  );

  const hasAnySignals = likedItems.length > 0 || watchlistItems.length > 0 || watchedSignals.length > 0;

  const personalizedCacheKey = useMemo(() => {
    const hasSignals = hasAnySignals || notificationList.length > 0 || watchlistAddedToday.length > 0;
    if (!hasSignals) return null;
    const dislikedKey = dislikedItems
      .map((d) => `${d.mediaType}-${d.id}`)
      .sort()
      .join(",");
    const animationSkulled = hiddenItemsList.filter((h) => h.genreIds?.includes(16)).length;
    return [
      [...likedItems.map((i) => `L${i.id}`), ...watchlistItems.map((i) => `Q${i.id}`), ...watchedSignals.map((i) => `W${i.id}r${i.rating}`), ...notificationList.map((i) => `N${i.id}`)].sort().join(","),
      dislikedKey,
      [...myProviders].sort((a, b) => a - b).join(","),
      `AS${animationSkulled}`,
      `BG${[...blockedGenres].sort((a, b) => a - b).join("_")}`,
      `EO${englishOnly ? "1" : "0"}`,
      `ER${[...preferredErasExplicit].sort().join("_")}`,
      `CT${contentTypeBiasPref}`,
    ].join("|");
  }, [likedItems, watchlistItems, watchedSignals, hasAnySignals, notificationList, watchlistAddedToday, dislikedItems, myProviders, hiddenItemsList, blockedGenres, englishOnly, preferredErasExplicit, contentTypeBiasPref]);

  type RankedRec = {
    id: number;
    mediaType: "movie" | "tv";
    title: string;
    posterPath: string;
    backdropPath: string;
    voteAverage: number;
    voteCount: number;
    popularity: number;
    releaseDate: string;
    overview: string;
    score: number;
    explanation: string;
    seedTitle?: string;
    becauseOfTitle?: string;
    runtime?: number;
  };

  type EasyTonightRec = {
    id: number;
    mediaType: "movie" | "tv";
    title: string;
    posterPath: string;
    voteAverage: number;
    voteCount: number;
    popularity: number;
    releaseDate: string;
    overview: string;
    reason: string;
  };

  type PersonalizedResponse = {
    buckets: {
      bestMatch: RankedRec[];
      becauseYouLiked: (RankedRec & { becauseOfTitle: string })[];
      hiddenGems: RankedRec[];
      easyTonight: EasyTonightRec[];
    };
    profileSummary?: { topGenres: string[]; topActors: string[]; prefersMoviesVsTv: string };
  };

  const { data: personalizedData, isLoading: personalizedLoading } = useQuery<PersonalizedResponse>({
    queryKey: ["personalized-recs", personalizedCacheKey],
    enabled: !!personalizedCacheKey,
    staleTime: 20 * 60 * 1000,
    queryFn: async () => {
      const res = await apiRequest("POST", "/api/recommendations/personalized", {
        liked: likedItems,
        disliked: dislikedItems.map((d) => ({ id: d.id, mediaType: d.mediaType })),
        watched: watchedSignals,
        watchlist: watchlistItems,
        notificationList,
        watchlistAddedToday,
        subscribedProviderIds: myProviders,
        hiddenItems: hiddenItemsList.map((h) => ({ id: h.id, mediaType: h.mediaType, genreIds: h.genreIds })),
        blockedGenreIds: blockedGenres,
        englishOnly,
        preferredErasExplicit,
        contentTypeBiasPref,
      });
      return res.json();
    },
  });

  const toTMDBItem = (rec: RankedRec): TMDBItem => ({
    id: rec.id,
    title: rec.title,
    name: rec.title,
    poster_path: rec.posterPath,
    vote_average: rec.voteAverage,
    vote_count: rec.voteCount,
    popularity: rec.popularity,
    release_date: rec.mediaType === "movie" ? rec.releaseDate : undefined,
    first_air_date: rec.mediaType === "tv" ? rec.releaseDate : undefined,
    overview: rec.overview,
    media_type: rec.mediaType,
    genre_ids: [],
    backdrop_path: null,
  });

  const filterRecs = useCallback(
    (recs: RankedRec[]) =>
      recs
        .filter(
          (r) => !dislikedItems.some((d) => d.id === r.id) && !shouldFilterHiddenTitle(r.id, r.mediaType, hiddenKeySet, "discovery_rail")
        )
        .map(toTMDBItem),
    [dislikedItems, hiddenKeySet]
  );

  const bestMatch = useMemo(() => filterRecs(personalizedData?.buckets?.bestMatch ?? []), [personalizedData, filterRecs]);
  const becauseYouLiked = useMemo(() => filterRecs(personalizedData?.buckets?.becauseYouLiked ?? []), [personalizedData, filterRecs]);
  const hiddenGems = useMemo(() => filterRecs(personalizedData?.buckets?.hiddenGems ?? []), [personalizedData, filterRecs]);

  useEffect(() => {
    if (bestMatch.length === 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const DAILY_PICK_KEY = "streamwise_daily_pick";
    AsyncStorage.getItem(DAILY_PICK_KEY).then((raw) => {
      if (raw) {
        try {
          const stored = JSON.parse(raw);
          if (stored.date === today) {
            setDailyPick(stored.pick);
            return;
          }
        } catch {}
      }
      const dayOfYear = Math.floor(
        (Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000
      );
      const pool = (personalizedData?.buckets?.bestMatch ?? []).slice(0, 10);
      if (pool.length === 0) return;
      const raw_pick = pool[dayOfYear % pool.length];
      const pick: DailyPickItem = {
        id: raw_pick.id,
        mediaType: raw_pick.mediaType,
        title: raw_pick.title,
        posterPath: raw_pick.posterPath,
        backdropPath: raw_pick.backdropPath ?? "",
        voteAverage: raw_pick.voteAverage,
        releaseDate: raw_pick.releaseDate,
        overview: raw_pick.overview,
        explanation: raw_pick.explanation ?? "",
      };
      setDailyPick(pick);
      AsyncStorage.setItem(DAILY_PICK_KEY, JSON.stringify({ date: today, pick }));
    });
  }, [personalizedData]);

  const easyTonight = useMemo((): TMDBItem[] => {
    return (personalizedData?.buckets?.easyTonight ?? []).map((r) => ({
      id: r.id,
      title: r.title,
      name: r.title,
      poster_path: r.posterPath,
      vote_average: r.voteAverage,
      vote_count: r.voteCount,
      popularity: r.popularity,
      release_date: r.mediaType === "movie" ? r.releaseDate : undefined,
      first_air_date: r.mediaType === "tv" ? r.releaseDate : undefined,
      overview: r.overview,
      media_type: r.mediaType,
      genre_ids: [],
      backdrop_path: null,
    }));
  }, [personalizedData]);

  const bylSeedTitle = useMemo(() => {
    const items = personalizedData?.buckets?.becauseYouLiked ?? [];
    if (items.length === 0) return null;
    const counts = new Map<string, number>();
    for (const item of items) {
      const t = item.becauseOfTitle;
      if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    if (counts.size === 0) return null;
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }, [personalizedData]);

  const { data: trending, isLoading: trendingLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/trending"],
  });

  const { data: nowPlaying, isLoading: nowPlayingLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/movies/now-playing"],
  });

  const { data: popularMovies, isLoading: popularLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/movies/popular"],
  });

  const { data: popularTV, isLoading: tvLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/tv/popular"],
  });

  const { data: topRatedTV, isLoading: topTVLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/tv/top-rated"],
  });

  const providerParam = useMemo(() => {
    if (myProviders.length === 0) return null;
    return getProviderParamString(myProviders);
  }, [myProviders]);

  const streamingQueryParams = useMemo(() => {
    if (!providerParam) return null;
    return `?with_watch_providers=${providerParam}&watch_region=US&with_watch_monetization_types=flatrate|free|ads&sort_by=popularity.desc`;
  }, [providerParam]);

  const { data: streamingMovies, isLoading: streamingMoviesLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/discover/movie", streamingQueryParams],
    enabled: !!streamingQueryParams,
  });

  const { data: streamingTV, isLoading: streamingTVLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/discover/tv", streamingQueryParams],
    enabled: !!streamingQueryParams,
  });

  const filtersNoActor = useMemo(
    () => ({ ...filters, actor: null }),
    [filters]
  );

  const streamingForYou = useMemo(() => {
    const movies = (streamingMovies?.results || []).map((m) => ({ ...m, media_type: "movie" }));
    const shows = (streamingTV?.results || []).map((s) => ({ ...s, media_type: "tv" }));
    const combined = [...movies, ...shows]
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const seen = new Set<string>();
    const unique: TMDBItem[] = [];
    for (const item of combined) {
      const key = makeTitleKey(item.id, item.media_type);
      if (!seen.has(key) && item.poster_path) {
        seen.add(key);
        unique.push(item as TMDBItem);
        if (unique.length >= 20) break;
      }
    }
    return (applyFilters(unique, filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "movie", hiddenKeySet, "home_feed")
    );
  }, [streamingMovies, streamingTV, filtersNoActor, hiddenKeySet]);

  const justAddedQueryParams = useMemo(() => {
    if (!providerParam) return null;
    const today = new Date();
    const thirtyDaysAgo = new Date(today);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dateTo = today.toISOString().split("T")[0];
    const dateFrom = thirtyDaysAgo.toISOString().split("T")[0];
    return {
      movie: `?with_watch_providers=${providerParam}&watch_region=US&with_watch_monetization_types=flatrate|free|ads&sort_by=primary_release_date.desc&primary_release_date.gte=${dateFrom}&primary_release_date.lte=${dateTo}`,
      tv: `?with_watch_providers=${providerParam}&watch_region=US&with_watch_monetization_types=flatrate|free|ads&sort_by=first_air_date.desc&first_air_date.gte=${dateFrom}&first_air_date.lte=${dateTo}`,
    };
  }, [providerParam]);

  const { data: justAddedMovies, isLoading: justAddedMoviesLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/discover/movie", justAddedQueryParams?.movie ?? ""],
    enabled: !!justAddedQueryParams,
  });

  const { data: justAddedTV, isLoading: justAddedTVLoading } = useQuery<{ results: TMDBItem[] }>({
    queryKey: ["/api/discover/tv", justAddedQueryParams?.tv ?? ""],
    enabled: !!justAddedQueryParams,
  });

  const justAdded = useMemo(() => {
    const movies = (justAddedMovies?.results || []).map((m) => ({ ...m, media_type: "movie" }));
    const shows = (justAddedTV?.results || []).map((s) => ({ ...s, media_type: "tv" }));
    const combined = [...movies, ...shows]
      .sort((a, b) => {
        const dateA = (a as any).release_date || (a as any).first_air_date || "";
        const dateB = (b as any).release_date || (b as any).first_air_date || "";
        return dateB.localeCompare(dateA);
      });
    const seen = new Set<string>();
    const unique: TMDBItem[] = [];
    for (const item of combined) {
      const key = makeTitleKey(item.id, item.media_type);
      if (!seen.has(key) && item.poster_path) {
        seen.add(key);
        unique.push(item as TMDBItem);
        if (unique.length >= 20) break;
      }
    }
    return (applyFilters(unique, filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "movie", hiddenKeySet, "home_feed")
    );
  }, [justAddedMovies, justAddedTV, filtersNoActor, hiddenKeySet]);

  const { data: actorCredits, isLoading: actorCreditsLoading } = useQuery<{ cast: ActorCredit[] }>({
    queryKey: ["/api/person", String(filters.actor?.id), "credits"],
    enabled: !!filters.actor,
  });

  const actorMovies = useMemo(() => {
    if (!filters.actor || !actorCredits?.cast) return [];
    const movies = actorCredits.cast
      .filter((c) => c.media_type === "movie" && c.poster_path)
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const seen = new Set<number>();
    const unique: TMDBItem[] = [];
    for (const m of movies) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        unique.push(m);
      }
    }
    return applyFilters(unique, { ...filters, actor: null }) as TMDBItem[];
  }, [actorCredits, filters]);

  const actorTV = useMemo(() => {
    if (!filters.actor || !actorCredits?.cast) return [];
    const shows = actorCredits.cast
      .filter((c) => c.media_type === "tv" && c.poster_path)
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    const seen = new Set<number>();
    const unique: TMDBItem[] = [];
    for (const s of shows) {
      if (!seen.has(s.id)) {
        seen.add(s.id);
        unique.push(s);
      }
    }
    return applyFilters(unique, { ...filters, actor: null }) as TMDBItem[];
  }, [actorCredits, filters]);

  const actorTopRated = useMemo(() => {
    if (!filters.actor || !actorCredits?.cast) return [];
    const all = actorCredits.cast
      .filter((c) => c.poster_path && c.vote_average >= 7 && c.vote_count > 50)
      .sort((a, b) => b.vote_average - a.vote_average);
    const seen = new Set<string>();
    const unique: TMDBItem[] = [];
    for (const item of all) {
      const key = makeTitleKey(item.id, item.media_type ?? "movie");
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(item);
      }
    }
    return applyFilters(unique, { ...filters, actor: null }) as TMDBItem[];
  }, [actorCredits, filters]);

  const isEnglish = (item: TMDBItem) => !englishOnly || !item.original_language || item.original_language === "en";
  const blockedGenreSet = useMemo(() => new Set(blockedGenres), [blockedGenres]);
  const notBlocked = (item: TMDBItem) =>
    blockedGenreSet.size === 0 || !(item.genre_ids ?? []).some((g) => blockedGenreSet.has(g));

  const filteredTrending = useMemo(
    () => (applyFilters(trending?.results || [], filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "movie", hiddenKeySet, "home_feed") && isEnglish(item) && notBlocked(item)
    ),
    [trending, filtersNoActor, hiddenKeySet, englishOnly, blockedGenreSet]
  );
  const filteredNowPlaying = useMemo(
    () => (applyFilters(nowPlaying?.results || [], filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "movie", hiddenKeySet, "home_feed") && isEnglish(item) && notBlocked(item)
    ),
    [nowPlaying, filtersNoActor, hiddenKeySet, englishOnly, blockedGenreSet]
  );
  const filteredPopularMovies = useMemo(
    () => (applyFilters(popularMovies?.results || [], filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "movie", hiddenKeySet, "home_feed") && isEnglish(item) && notBlocked(item)
    ),
    [popularMovies, filtersNoActor, hiddenKeySet, englishOnly, blockedGenreSet]
  );
  const filteredPopularTV = useMemo(
    () => (applyFilters(popularTV?.results || [], filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "tv", hiddenKeySet, "home_feed") && isEnglish(item) && notBlocked(item)
    ),
    [popularTV, filtersNoActor, hiddenKeySet, englishOnly, blockedGenreSet]
  );
  const filteredTopRatedTV = useMemo(
    () => (applyFilters(topRatedTV?.results || [], filtersNoActor) as TMDBItem[]).filter(
      (item) => !shouldFilterHiddenTitle(item.id, (item as any).media_type ?? "tv", hiddenKeySet, "home_feed") && isEnglish(item) && notBlocked(item)
    ),
    [topRatedTV, filtersNoActor, hiddenKeySet, englishOnly, blockedGenreSet]
  );

  const onRefresh = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["/api/trending"] });
    queryClient.invalidateQueries({ queryKey: ["/api/movies/now-playing"] });
    queryClient.invalidateQueries({ queryKey: ["/api/movies/popular"] });
    queryClient.invalidateQueries({ queryKey: ["/api/tv/popular"] });
    queryClient.invalidateQueries({ queryKey: ["/api/tv/top-rated"] });
    queryClient.invalidateQueries({ queryKey: ["personalized-recs"] });
    if (streamingQueryParams) {
      queryClient.invalidateQueries({ queryKey: ["/api/discover/movie", streamingQueryParams] });
      queryClient.invalidateQueries({ queryKey: ["/api/discover/tv", streamingQueryParams] });
    }
    getLikedIds().then(setLikedItems);
    getDislikedList().then(setDislikedItems);
    getHiddenList().then((list) => {
      setHiddenItemsList(list);
      setHiddenKeySet(new Set(list.map((h) => `${h.mediaType}-${h.id}`)));
    });
    getSelectedServices().then(setMyProviders);
    if (filters.actor) {
      queryClient.invalidateQueries({ queryKey: ["/api/person", String(filters.actor.id), "credits"] });
    }
  }, [queryClient, filters.actor]);

  const isRefreshing =
    trendingLoading && nowPlayingLoading && popularLoading && tvLoading && topTVLoading;

  const activeGenreNames = filters.genreIds
    .map((id) => GENRE_LIST.find((g) => g.id === id)?.name)
    .filter(Boolean);

  const showActorView = !!filters.actor;

  return (
    <View style={styles.container}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={!!isRefreshing}
            onRefresh={onRefresh}
            tintColor={Colors.dark.tint}
          />
        }
      >
        <View style={{ paddingTop: insets.top + webTopInset }}>
          <View style={styles.heroContainer}>
            <LinearGradient
              colors={["#1a1a2e", "#16213e", "#0f3460"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.heroOrb1} />
            <View style={styles.heroOrb2} />
            <View style={styles.heroOrb3} />
            <LinearGradient
              colors={[Colors.dark.background, "transparent"]}
              style={styles.heroFadeTop}
            />
            <LinearGradient
              colors={["transparent", Colors.dark.background]}
              style={styles.heroFadeBottom}
            />
            <View style={styles.headerRow}>
              <Text style={styles.logo}>StreamWise</Text>
              <Pressable
                onPress={() => setFilterVisible(true)}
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
          </View>

          <Pressable
            onPress={() => router.push("/(tabs)/search")}
            style={({ pressed }) => [
              styles.homeSearchBar,
              { opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Ionicons name="search" size={18} color={Colors.dark.textMuted} />
            <Text style={styles.homeSearchPlaceholder}>What do you want to watch?</Text>
          </Pressable>

          {filtersActive && (
            <View style={styles.activeFiltersRow}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 16, gap: 6 }}
              >
                {filters.actor && (
                  <View style={styles.activeChip}>
                    <Ionicons name="person" size={11} color={Colors.dark.tint} />
                    <Text style={styles.activeChipText}>{filters.actor.name}</Text>
                  </View>
                )}
                {filters.minRating > 0 && (
                  <View style={styles.activeChip}>
                    <Ionicons name="star" size={11} color={Colors.dark.accent} />
                    <Text style={styles.activeChipText}>{filters.minRating}+</Text>
                  </View>
                )}
                {(filters.yearFrom > 1900 || filters.yearTo < new Date().getFullYear() + 2) && (
                  <View style={styles.activeChip}>
                    <Ionicons name="calendar" size={11} color={Colors.dark.tint} />
                    <Text style={styles.activeChipText}>
                      {filters.yearFrom > 1900 && filters.yearTo < new Date().getFullYear() + 2
                        ? `${filters.yearFrom}–${filters.yearTo}`
                        : filters.yearFrom > 1900
                        ? `From ${filters.yearFrom}`
                        : `Up to ${filters.yearTo}`}
                    </Text>
                  </View>
                )}
                {activeGenreNames.map((name) => (
                  <View key={name} style={styles.activeChip}>
                    <Text style={styles.activeChipText}>{name}</Text>
                  </View>
                ))}
                <Pressable
                  onPress={() => setFilters(DEFAULT_FILTERS)}
                  style={styles.clearChip}
                  hitSlop={4}
                >
                  <Ionicons name="close" size={14} color={Colors.dark.accentRed} />
                  <Text style={styles.clearChipText}>Clear</Text>
                </Pressable>
              </ScrollView>
            </View>
          )}

          {showActorView ? (
            <>
              <SectionHeader title={`${filters.actor!.name}'s Top Rated`} />
              <HeroSection
                items={actorTopRated}
                isLoading={actorCreditsLoading}
              />

              <SectionHeader title="Movies" />
              <HorizontalList
                items={actorMovies}
                isLoading={actorCreditsLoading}
              />

              <SectionHeader title="TV Shows" />
              <HorizontalList
                items={actorTV}
                isLoading={actorCreditsLoading}
              />
            </>
          ) : (
            <>
              {(droppingTodayPick ?? dailyPick) && !filtersActive ? (() => {
                const pick = droppingTodayPick ?? dailyPick!;
                return (
                  <DailyPickCard
                    item={pick}
                    onPress={() =>
                      router.push({
                        pathname: "/detail/[type]/[id]",
                        params: { type: pick.mediaType, id: String(pick.id) },
                      })
                    }
                  />
                );
              })() : null}

              {hasAnySignals && (bestMatch.length > 0 || personalizedLoading) ? (
                <>
                  <SectionHeader title="Suggested for You" />
                  <HorizontalList
                    items={applyFilters(bestMatch, filtersNoActor) as TMDBItem[]}
                    isLoading={personalizedLoading}
                  />
                </>
              ) : null}

              {becauseYouLiked.length > 0 ? (
                <>
                  <SectionHeader title={bylSeedTitle ? `Because You Watched ${bylSeedTitle}` : "Because You Watched"} />
                  <HorizontalList
                    items={applyFilters(becauseYouLiked, filtersNoActor) as TMDBItem[]}
                    isLoading={false}
                  />
                </>
              ) : null}

              {myProviders.length > 0 && (streamingForYou.length > 0 || streamingMoviesLoading || streamingTVLoading) ? (
                <>
                  <SectionHeader
                    title="Streaming for You"
                    onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "Streaming for You", endpoint: `/api/discover/movie${streamingQueryParams}` } })}
                  />
                  <HorizontalList
                    items={streamingForYou}
                    isLoading={streamingMoviesLoading || streamingTVLoading}
                  />
                </>
              ) : null}

              {friends.length > 0 && (
                <>
                  <SectionHeader title="Friends & Family" />
                  <FlatList
                    data={friends}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingHorizontal: 16 }}
                    keyExtractor={(item) => `friend-${item.code}`}
                    renderItem={({ item: friend }) => (
                      <Pressable
                        onPress={() => router.push({ pathname: "/matchmaker", params: { code: friend.code } } as any)}
                        style={({ pressed }) => [styles.friendCard, { opacity: pressed ? 0.8 : 1 }]}
                      >
                        <View style={styles.friendAvatar}>
                          <Text style={styles.friendInitial}>
                            {friend.displayName.charAt(0).toUpperCase()}
                          </Text>
                        </View>
                        <Text style={styles.friendName} numberOfLines={1}>{friend.displayName}</Text>
                        <Text style={styles.friendMatch}>{Math.round(friend.matchPercent)}% match</Text>
                        {friend.recommendations.length > 0 && (
                          <View style={styles.friendRecRow}>
                            {friend.recommendations.slice(0, 3).map((rec) => (
                              <View key={rec.id} style={styles.friendRecPoster}>
                                {rec.poster ? (
                                  <Image
                                    source={{ uri: `https://image.tmdb.org/t/p/w92${rec.poster}` }}
                                    style={styles.friendRecImg}
                                    contentFit="cover"
                                  />
                                ) : (
                                  <View style={[styles.friendRecImg, { backgroundColor: Colors.dark.surface }]} />
                                )}
                              </View>
                            ))}
                          </View>
                        )}
                      </Pressable>
                    )}
                    scrollEnabled={friends.length > 0}
                  />
                </>
              )}

              {myProviders.length > 0 && (justAdded.length > 0 || justAddedMoviesLoading || justAddedTVLoading) ? (
                <>
                  <SectionHeader
                    title="Just Added"
                    onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "Just Added", endpoint: `/api/discover/movie${justAddedQueryParams?.movie}` } })}
                  />
                  <HorizontalList
                    items={justAdded}
                    isLoading={justAddedMoviesLoading || justAddedTVLoading}
                  />
                </>
              ) : null}

              <SectionHeader
                title="Trending This Week"
                onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "Trending This Week", endpoint: "/api/trending" } })}
              />
              <HeroSection
                items={filteredTrending}
                isLoading={trendingLoading}
              />

              <SectionHeader
                title="New Releases"
                onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "New Releases", endpoint: "/api/movies/now-playing" } })}
              />
              <HorizontalList
                items={filteredNowPlaying}
                isLoading={nowPlayingLoading}
              />

              <SectionHeader
                title="Popular Movies"
                onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "Popular Movies", endpoint: "/api/movies/popular" } })}
              />
              <HorizontalList
                items={filteredPopularMovies}
                isLoading={popularLoading}
              />

              <SectionHeader
                title="Popular TV Shows"
                onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "Popular TV Shows", endpoint: "/api/tv/popular" } })}
              />
              <HorizontalList
                items={filteredPopularTV}
                isLoading={tvLoading}
              />

              <SectionHeader
                title="Top Rated TV"
                onSeeAll={() => router.push({ pathname: "/see-all", params: { title: "Top Rated TV", endpoint: "/api/tv/top-rated" } })}
              />
              <HorizontalList
                items={filteredTopRatedTV}
                isLoading={topTVLoading}
                size="small"
              />

              {hiddenGems.length > 0 ? (
                <>
                  <SectionHeader title="Hidden Gems" />
                  <HorizontalList
                    items={applyFilters(hiddenGems, filtersNoActor) as TMDBItem[]}
                    isLoading={false}
                  />
                </>
              ) : null}

              {easyTonight.length > 0 ? (
                <>
                  <SectionHeader title="Easy Tonight" />
                  <HorizontalList
                    items={easyTonight}
                    isLoading={false}
                  />
                </>
              ) : null}

            </>
          )}

          <View style={{ height: 120 }} />
        </View>
      </ScrollView>

      <FilterModal
        visible={filterVisible}
        onClose={() => setFilterVisible(false)}
        filters={filters}
        onApply={setFilters}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  heroContainer: {
    position: "relative" as const,
    overflow: "hidden",
    paddingTop: 12,
    paddingBottom: 20,
  },
  heroOrb1: {
    position: "absolute" as const,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(26, 188, 156, 0.12)",
    top: -40,
    right: -30,
  },
  heroOrb2: {
    position: "absolute" as const,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: "rgba(155, 89, 182, 0.1)",
    bottom: -20,
    left: 20,
  },
  heroOrb3: {
    position: "absolute" as const,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: "rgba(52, 152, 219, 0.08)",
    top: 10,
    left: "40%" as any,
  },
  heroFadeTop: {
    position: "absolute" as const,
    top: 0,
    left: 0,
    right: 0,
    height: 30,
  },
  heroFadeBottom: {
    position: "absolute" as const,
    bottom: 0,
    left: 0,
    right: 0,
    height: 30,
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  homeSearchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 14,
    marginHorizontal: 16,
    marginBottom: 12,
    paddingHorizontal: 14,
    height: 46,
    gap: 10,
  },
  homeSearchPlaceholder: {
    color: Colors.dark.textMuted,
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    flex: 1,
  },
  logo: {
    color: "#FFFFFF",
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  filterBtn: {
    width: 40,
    height: 40,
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
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.dark.accent,
  },
  activeFiltersRow: {
    marginBottom: 4,
  },
  activeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: Colors.dark.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  activeChipText: {
    color: Colors.dark.text,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  clearChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "rgba(239,68,68,0.12)",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)",
  },
  clearChipText: {
    color: Colors.dark.accentRed,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  emptyRow: {
    paddingHorizontal: 16,
    paddingVertical: 24,
    alignItems: "center",
  },
  emptyText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  friendCard: {
    width: 120,
    backgroundColor: Colors.dark.surface,
    borderRadius: 14,
    padding: 12,
    marginRight: 10,
    alignItems: "center" as const,
  },
  friendAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.dark.tint + "25",
    alignItems: "center" as const,
    justifyContent: "center" as const,
    marginBottom: 8,
  },
  friendInitial: {
    color: Colors.dark.tint,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  friendName: {
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
    textAlign: "center" as const,
  },
  friendMatch: {
    color: Colors.dark.textSecondary,
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    marginBottom: 8,
  },
  friendRecRow: {
    flexDirection: "row" as const,
    gap: 3,
  },
  friendRecPoster: {
    borderRadius: 4,
    overflow: "hidden" as const,
  },
  friendRecImg: {
    width: 28,
    height: 42,
    borderRadius: 4,
  },
});
