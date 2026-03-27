import { useCallback, useState, useEffect, useRef, useMemo } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  useWindowDimensions,
  ActivityIndicator,
  Platform,
  Linking,
  Share,
  Modal,
  FlatList,
  TextInput,
  Alert,
  KeyboardAvoidingView,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getApiUrl, apiRequest } from "@/lib/query-client";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, FontAwesome, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  MovieDetails,
  TVDetails,
  TMDBItem,
  TMDBReview,
  getTitle,
  getYear,
  getBackdropUrl,
  getPosterUrl,
  getRatingColor,
  getMediaType,
  WatchProviderRegion,
} from "@/lib/types";
import { ProviderSection, PriceMap } from "@/components/ProviderBadge";
import { useTrackTitleView } from "@/hooks/useTrackTitleView";
import { trackEvent } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";
import { PosterCard } from "@/components/PosterCard";
import { UpcomingEpisodeBanner } from "@/components/UpcomingEpisode";
import { addToWatchlist, removeFromWatchlist, isInWatchlist } from "@/lib/watchlist";
import { getWatchedEntry, addWatched, removeWatched, WatchedItem } from "@/lib/watched";
import { getPreference, addLiked, addDisliked, removePreference, addHidden, removeHidden, isHiddenTitle, getSkipHideDialog, setSkipHideDialog } from "@/lib/preferences";
import { EpisodeInfo, checkAndScheduleUpcomingEpisodes } from "@/lib/episode-notifications";
import { RatingModal } from "@/components/RatingModal";
import { AchievementModal } from "@/components/AchievementModal";
import WatchProgressSection from "@/components/WatchProgress";
import { getDeviceId, getDisplayName, setDisplayName } from "@/lib/device-identity";
import { recordWatchDay } from "@/lib/streaks";
import { checkAchievementsAndNotify } from "@/lib/achievement-notifications";
import { Achievement } from "@/lib/achievements";
import Colors from "@/constants/colors";
import {
  scheduleWatchReminder,
  getReminderForItem,
  cancelReminder,
  WatchReminder,
} from "@/lib/watch-reminders";

function CastItem({ id: personId, name, character, profilePath }: { id: number; name: string; character: string; profilePath: string | null }) {
  const imageUrl = profilePath
    ? `https://image.tmdb.org/t/p/w185${profilePath}`
    : null;

  return (
    <Pressable
      style={({ pressed }) => [castStyles.container, { opacity: pressed ? 0.7 : 1 }]}
      onPress={() => router.push({ pathname: "/person/[id]", params: { id: String(personId) } })}
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={castStyles.photo} contentFit="cover" />
      ) : (
        <View style={[castStyles.photo, castStyles.placeholder]}>
          <Ionicons name="person" size={20} color={Colors.dark.textMuted} />
        </View>
      )}
      <Text style={castStyles.name} numberOfLines={1}>{name}</Text>
      <Text style={castStyles.character} numberOfLines={1}>{character}</Text>
    </Pressable>
  );
}

const castStyles = StyleSheet.create({
  container: { width: 80, marginRight: 12, alignItems: "center" },
  photo: { width: 60, height: 60, borderRadius: 30, marginBottom: 6 },
  placeholder: {
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  name: {
    color: Colors.dark.text,
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  character: {
    color: Colors.dark.textMuted,
    fontSize: 10,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
  },
});

function MentionText({ text, style }: { text: string; style?: any }) {
  const parts = text.split(/(@\w+)/g);
  return (
    <Text style={style}>
      {parts.map((part, i) => {
        if (part.startsWith("@")) {
          return (
            <Text key={i} style={{ color: Colors.dark.tint, fontFamily: "Inter_600SemiBold" }}>
              {part}
            </Text>
          );
        }
        return part;
      })}
    </Text>
  );
}

export default function DetailScreen() {
  const { type, id, action } = useLocalSearchParams<{ type: string; id: string; action?: string }>();
  const deepLinkHandled = useRef(false);
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const isTablet = screenWidth >= 768;
  const [inWatchlist, setInWatchlist] = useState(false);
  const [watchedEntry, setWatchedEntry] = useState<WatchedItem | null>(null);
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [showHighRatingShare, setShowHighRatingShare] = useState(false);
  const [upcomingEpisode, setUpcomingEpisode] = useState<EpisodeInfo | null>(null);
  const [preference, setPreference] = useState<"liked" | "disliked" | null>(null);
  const [isHidden, setIsHidden] = useState(false);
  const [showHideDialog, setShowHideDialog] = useState(false);
  const [skipHideDialog, setSkipHideDialogState] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [reviewsVisible, setReviewsVisible] = useState(false);
  const [reviewFilter, setReviewFilter] = useState<number | null>(null);
  const [reviewTab, setReviewTab] = useState<"tmdb" | "community">("tmdb");
  const [writeReviewVisible, setWriteReviewVisible] = useState(false);
  const [reviewText, setReviewText] = useState("");
  const [reviewRatingInput, setReviewRatingInput] = useState<number | null>(null);
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [deviceId, setDeviceIdState] = useState("");
  const [savedDisplayName, setSavedDisplayName] = useState<string | null>(null);
  const [celebrationAchievement, setCelebrationAchievement] = useState<Achievement | null>(null);
  const [celebrationQueue, setCelebrationQueue] = useState<Achievement[]>([]);
  const [activeReminder, setActiveReminder] = useState<WatchReminder | null>(null);
  const [reminderModalVisible, setReminderModalVisible] = useState(false);
  const queryClient = useQueryClient();
  const webTopInset = Platform.OS === "web" ? 67 : 0;

  const { data, isLoading, error } = useQuery<MovieDetails | TVDetails>({
    queryKey: [`/api/${type}/${id}`],
    enabled: !!type && !!id,
  });

  const { data: userReviewsData } = useQuery<{ results: any[] }>({
    queryKey: [`/api/reviews/${type}/${id}`],
    enabled: !!type && !!id,
  });
  const communityReviews = userReviewsData?.results || [];

  const [pricingEnabled, setPricingEnabled] = useState(false);
  const { data: pricesData, isLoading: isPricesLoading } = useQuery<{ prices: { provider: string; rent?: number; buy?: number }[]; lowestRent: any; lowestBuy: any }>({
    queryKey: ["/api/prices", type, id],
    enabled: !!data && !!id && pricingEnabled,
    staleTime: 60 * 60 * 1000,
  });
  const priceMap = useMemo<PriceMap>(() => {
    const m: PriceMap = new Map();
    pricesData?.prices?.forEach((p) => {
      m.set(p.provider.toLowerCase(), { rent: p.rent, buy: p.buy });
    });
    return m;
  }, [pricesData]);

  const submitReviewMutation = useMutation({
    mutationFn: async (payload: { mediaType: string; mediaId: number; deviceId: string; displayName: string; rating: number | null; content: string }) => {
      const res = await apiRequest("POST", "/api/reviews", payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/reviews/${type}/${id}`] });
      setWriteReviewVisible(false);
      setReviewText("");
      setReviewRatingInput(null);
      setReviewTab("community");
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    },
  });

  const deleteReviewMutation = useMutation({
    mutationFn: async (reviewId: number) => {
      const did = await getDeviceId();
      const baseUrl = getApiUrl();
      const url = new URL(`/api/reviews/${reviewId}`, baseUrl);
      const res = await fetch(url.toString(), {
        method: "DELETE",
        headers: { "x-device-id": did },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to delete review");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/reviews/${type}/${id}`] });
    },
  });

  useEffect(() => {
    getDeviceId().then(setDeviceIdState);
    getDisplayName().then((name) => {
      setSavedDisplayName(name);
      if (name) setDisplayNameInput(name);
    });
  }, []);

  useEffect(() => {
    if (id) {
      isInWatchlist(Number(id)).then(setInWatchlist);
      getWatchedEntry(Number(id)).then(setWatchedEntry);
      getPreference(Number(id)).then(setPreference);
      getReminderForItem(Number(id)).then(setActiveReminder);
      isHiddenTitle(Number(id)).then(setIsHidden);
      getSkipHideDialog().then(setSkipHideDialogState);
    }
  }, [id]);

  useEffect(() => {
    if (action === "watchlist" && data && !deepLinkHandled.current) {
      deepLinkHandled.current = true;
      isInWatchlist(Number(id)).then((already) => {
        if (!already) {
          const item: TMDBItem = {
            id: data.id,
            title: (data as MovieDetails).title,
            name: (data as TVDetails).name,
            overview: data.overview,
            poster_path: data.poster_path,
            backdrop_path: data.backdrop_path,
            vote_average: data.vote_average,
            vote_count: data.vote_count,
            release_date: (data as MovieDetails).release_date,
            first_air_date: (data as TVDetails).first_air_date,
            media_type: type,
            popularity: data.popularity,
          };
          addToWatchlist(item).then(() => {
            setInWatchlist(true);
            if (Platform.OS !== "web") {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            }
          });
        } else {
          setInWatchlist(true);
        }
      });
    }
  }, [action, data, id, type]);

  useEffect(() => {
    if (type === "tv" && data) {
      const tvData = data as TVDetails;
      const nextEp = (tvData as any).next_episode_to_air;
      const lastEp = (tvData as any).last_episode_to_air;
      const networks = ((tvData as any).networks || []).map((n: any) => n.name);
      if (nextEp) {
        setUpcomingEpisode({
          showId: tvData.id,
          showName: tvData.name || "",
          posterPath: tvData.poster_path,
          backdropPath: tvData.backdrop_path,
          networks,
          episode: {
            id: nextEp.id,
            name: nextEp.name || "",
            overview: nextEp.overview || "",
            seasonNumber: nextEp.season_number,
            episodeNumber: nextEp.episode_number,
            airDate: nextEp.air_date || "",
            stillPath: nextEp.still_path,
          },
          status: (tvData as any).status || "",
          type: "upcoming",
        });
      } else if (lastEp && (tvData as any).status === "Returning Series") {
        setUpcomingEpisode({
          showId: tvData.id,
          showName: tvData.name || "",
          posterPath: tvData.poster_path,
          backdropPath: tvData.backdrop_path,
          networks,
          episode: {
            id: lastEp.id,
            name: lastEp.name || "",
            overview: lastEp.overview || "",
            seasonNumber: lastEp.season_number,
            episodeNumber: lastEp.episode_number,
            airDate: lastEp.air_date || "",
            stillPath: lastEp.still_path,
          },
          status: (tvData as any).status || "",
          type: "latest",
        });
      }
    }
  }, [type, data]);

  const showCelebrations = useCallback((achievements: Achievement[]) => {
    if (achievements.length === 0) return;
    setCelebrationQueue(achievements.slice(1));
    setCelebrationAchievement(achievements[0]);
  }, []);

  const handleCelebrationClose = useCallback(() => {
    setCelebrationAchievement(null);
    setTimeout(() => {
      setCelebrationQueue((prev) => {
        if (prev.length > 0) {
          setCelebrationAchievement(prev[0]);
          return prev.slice(1);
        }
        return prev;
      });
    }, 300);
  }, []);

  const buildTMDBItem = useCallback((): TMDBItem | null => {
    if (!data) return null;
    return {
      id: data.id,
      title: (data as MovieDetails).title,
      name: (data as TVDetails).name,
      overview: data.overview,
      poster_path: data.poster_path,
      backdrop_path: data.backdrop_path,
      vote_average: data.vote_average,
      vote_count: data.vote_count,
      release_date: (data as MovieDetails).release_date,
      first_air_date: (data as TVDetails).first_air_date,
      media_type: type,
      popularity: data.popularity,
    };
  }, [data, type]);

  const toggleWatchlist = useCallback(async () => {
    if (!data) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const item: TMDBItem = {
      id: data.id,
      title: (data as MovieDetails).title,
      name: (data as TVDetails).name,
      overview: data.overview,
      poster_path: data.poster_path,
      backdrop_path: data.backdrop_path,
      vote_average: data.vote_average,
      vote_count: data.vote_count,
      release_date: (data as MovieDetails).release_date,
      first_air_date: (data as TVDetails).first_air_date,
      media_type: type,
      popularity: data.popularity,
    };
    const titleName = (data as any).title || (data as any).name || "";
    if (inWatchlist) {
      trackEvent(EVENTS.WATCHLIST_REMOVED, { title_id: data.id, title_name: titleName, media_type: type as "movie" | "tv" });
      await removeFromWatchlist(data.id);
      setInWatchlist(false);
    } else {
      trackEvent(EVENTS.WATCHLIST_ADDED, { title_id: data.id, title_name: titleName, media_type: type as "movie" | "tv" });
      await addToWatchlist(item);
      setInWatchlist(true);
      const newAchievements = await checkAchievementsAndNotify();
      showCelebrations(newAchievements);
    }
  }, [data, inWatchlist, type, showCelebrations]);

  const handleRatingSubmit = useCallback(async (rating: number) => {
    const item = buildTMDBItem();
    if (!item) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    await addWatched(item, rating, type!);
    await recordWatchDay();
    setWatchedEntry({ item, rating, watchedAt: new Date().toISOString(), mediaType: type! });
    setRatingModalVisible(false);
    const newAchievements = await checkAchievementsAndNotify();
    showCelebrations(newAchievements);
    if (rating >= 8) {
      setTimeout(() => setShowHighRatingShare(true), 450);
    }
  }, [buildTMDBItem, type, showCelebrations]);

  const handleRemoveWatched = useCallback(async () => {
    if (!data) return;
    await removeWatched(data.id);
    setWatchedEntry(null);
    setRatingModalVisible(false);
  }, [data]);

  const handleThumbsUp = useCallback(async () => {
    if (!data || !type) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const titleName = (data as any).title || (data as any).name || "";
    if (preference === "liked") {
      await removePreference(data.id);
      setPreference(null);
    } else {
      trackEvent(EVENTS.FAVORITE_ADDED, { title_id: data.id, title_name: titleName, media_type: type as "movie" | "tv" });
      await addLiked(data.id, type);
      setPreference("liked");
      const newAchievements = await checkAchievementsAndNotify();
      showCelebrations(newAchievements);
    }
  }, [data, type, preference, showCelebrations]);

  const handleThumbsDown = useCallback(async () => {
    if (!data || !type) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const titleName = (data as any).title || (data as any).name || "";
    if (preference === "disliked") {
      await removePreference(data.id);
      setPreference(null);
    } else {
      trackEvent(EVENTS.FAVORITE_REMOVED, { title_id: data.id, title_name: titleName, media_type: type as "movie" | "tv" });
      await addDisliked(data.id, type);
      setPreference("disliked");
    }
  }, [data, type, preference]);

  const performHide = useCallback(async () => {
    if (!data || !type) return;
    if (isHidden) {
      await removeHidden(data.id);
      setIsHidden(false);
    } else {
      const genreIds: number[] = (data.genres ?? []).map((g: any) => g.id).filter(Boolean);
      await addHidden(data.id, type, genreIds);
      setIsHidden(true);
    }
  }, [data, type, isHidden]);

  const handleSkull = useCallback(async () => {
    if (!data || !type) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    if (isHidden) {
      await performHide();
      return;
    }
    if (skipHideDialog) {
      await performHide();
      return;
    }
    setShowHideDialog(true);
  }, [data, type, isHidden, skipHideDialog, performHide]);

  const handleHideDialogAction = useCallback(async (remember: boolean) => {
    setShowHideDialog(false);
    if (remember) {
      await setSkipHideDialog(true);
      setSkipHideDialogState(true);
    }
    await performHide();
  }, [performHide]);

  const handleReminderCancel = useCallback(async () => {
    if (!activeReminder) return;
    await cancelReminder(activeReminder.id);
    setActiveReminder(null);
    if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    Alert.alert("Reminder Cancelled", "Your watch reminder has been removed.");
  }, [activeReminder]);

  const handleReminderSet = useCallback(async (date: Date) => {
    if (!data) return;
    const title = (data as any).title || (data as any).name || "this";
    const reminder = await scheduleWatchReminder(
      Number(id),
      type as "movie" | "tv",
      title,
      data.poster_path,
      date,
    );
    if (reminder) {
      setActiveReminder(reminder);
      setReminderModalVisible(false);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const formattedDate = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      Alert.alert("Reminder Set!", `You'll be notified to watch on ${formattedDate}.`);
    } else {
      Alert.alert("Couldn't set reminder", "Please enable notifications in your device settings.");
    }
  }, [data, id, type]);

  const handleShare = useCallback(async () => {
    if (!data) return;
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const shareTitle = getTitle(data);
    const shareYear = getYear(data);
    const shareRating = data.vote_average?.toFixed(1);
    const shareGenres = (data.genres || []).map((g) => g.name).slice(0, 3).join(", ");
    const isShareMovie = type === "movie";
    const shareRuntime = isShareMovie ? (data as MovieDetails).runtime : null;
    const shareSeasons = !isShareMovie ? (data as TVDetails).number_of_seasons : null;
    const deepLink = `streamwise://detail/${type}/${data.id}`;

    // Build a clean, readable message
    let message = shareTitle;
    if (shareYear) message += ` (${shareYear})`;
    message += "\n";
    if (shareRating) message += `\u2B50 ${shareRating}/10`;
    if (shareGenres) message += `  \u2022  ${shareGenres}`;
    if (shareRuntime) message += `\n\u23F1 ${Math.floor(shareRuntime / 60)}h ${shareRuntime % 60}m`;
    if (shareSeasons) message += `\n\uD83D\uDCFA ${shareSeasons} Season${shareSeasons > 1 ? "s" : ""}`;
    if (data.tagline) message += `\n\n"${data.tagline}"`;
    message += "\n\nCheck it out on StreamWise \u2192";

    try {
      await Share.share({
        message,
        url: deepLink,
        title: shareTitle,
      });
    } catch {}
  }, [data, type]);

  useTrackTitleView(data?.id, data ? getTitle(data) : undefined, type as "movie" | "tv", "detail");

  if (isLoading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={Colors.dark.tint} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={[styles.container, styles.center]}>
        <Ionicons name="alert-circle-outline" size={48} color={Colors.dark.accentRed} />
        <Text style={styles.errorText}>Failed to load details</Text>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/")} style={styles.retryBtn}>
          <Text style={styles.retryText}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const title = getTitle(data);
  const year = getYear(data);
  const backdropUrl = getBackdropUrl(data.backdrop_path, "w1280");
  const posterUrl = getPosterUrl(data.poster_path, "w342");
  const rating = data.vote_average;
  const genres = data.genres || [];
  const tagline = data.tagline;
  const isMovie = type === "movie";

  const LANGUAGE_NAMES: Record<string, string> = {
    es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese",
    ja: "Japanese", ko: "Korean", zh: "Chinese", hi: "Hindi", ar: "Arabic",
    ru: "Russian", tr: "Turkish", nl: "Dutch", pl: "Polish", sv: "Swedish",
    da: "Danish", no: "Norwegian", fi: "Finnish", th: "Thai", id: "Indonesian",
    ms: "Malay", vi: "Vietnamese", he: "Hebrew", ro: "Romanian", hu: "Hungarian",
    cs: "Czech", sk: "Slovak", uk: "Ukrainian", bg: "Bulgarian", hr: "Croatian",
    el: "Greek", fa: "Persian", ta: "Tamil", te: "Telugu", bn: "Bengali",
  };
  const rawLang = (data as any).original_language as string | undefined;
  const originalLangName = rawLang && rawLang !== "en"
    ? (LANGUAGE_NAMES[rawLang] ?? rawLang.toUpperCase())
    : null;
  const runtime = isMovie ? (data as MovieDetails).runtime : null;
  const seasons = !isMovie ? (data as TVDetails).number_of_seasons : null;
  const episodes = !isMovie ? (data as TVDetails).number_of_episodes : null;

  const watchProviders = data["watch/providers"]?.results?.US as WatchProviderRegion | undefined;
  const tvNetworks: { name: string; logo_path: string | null }[] = !isMovie ? ((data as any).networks || []) : [];
  const tvSeasons: { season_number: number; episode_count: number; name: string }[] = !isMovie ? ((data as any).seasons || []) : [];
  const movieHomepage: string | null = (data as any).homepage || null;
  const movieStatus: string = (data as any).status || "";
  const cast = data.credits?.cast?.slice(0, 20) || [];
  const director = data.credits?.crew?.find((c) => c.job === "Director");
  const recommendations = data.recommendations?.results?.slice(0, 10) || [];

  const hasMusicCrew = (data.credits?.crew || []).some((c) => {
    const job = (c.job || "").toLowerCase();
    return (
      job.includes("composer") ||
      job === "music" ||
      job === "music supervisor" ||
      job === "music director" ||
      job === "songs" ||
      job === "music producer" ||
      job === "music editor"
    );
  });

  const trailer = data.videos?.results?.find(
    (v) => v.type === "Trailer" && v.site === "YouTube"
  );

  const reviews: TMDBReview[] = data.reviews?.results || [];

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        <View style={[styles.backdropWrap, { height: isTablet ? 400 : 300 }]}>
          {backdropUrl ? (
            <Image source={{ uri: backdropUrl }} style={styles.backdrop} contentFit="cover" transition={400} />
          ) : (
            <View style={[styles.backdrop, { backgroundColor: Colors.dark.surfaceElevated }]} />
          )}
          <LinearGradient
            colors={["rgba(10,10,15,0.3)", "rgba(10,10,15,0.7)", Colors.dark.background]}
            locations={[0, 0.6, 1]}
            style={styles.backdropGradient}
          />
        </View>

        <View style={[styles.infoSection, isTablet && { maxWidth: 700, alignSelf: "center" as const, width: "100%" as any }]}>
          <View style={styles.posterRow}>
            {posterUrl && (
              <Image source={{ uri: posterUrl }} style={[styles.poster, isTablet && { width: 140, height: 210 }]} contentFit="cover" transition={300} />
            )}
            <View style={styles.metaCol}>
              <Text style={[styles.title, isTablet && { fontSize: 28 }]} numberOfLines={3}>{title}</Text>
              <View style={styles.metaRow}>
                {year ? <Text style={styles.metaText}>{year}</Text> : null}
                {runtime ? (
                  <Text style={styles.metaText}>{Math.floor(runtime / 60)}h {runtime % 60}m</Text>
                ) : null}
                {seasons != null ? (
                  <Text style={styles.metaText}>
                    {seasons} Season{seasons > 1 ? "s" : ""}
                  </Text>
                ) : null}
              </View>
              <View style={styles.ratingRow}>
                <Ionicons name="star" size={16} color={getRatingColor(rating)} />
                <Text style={[styles.ratingVal, { color: getRatingColor(rating) }]}>
                  {rating.toFixed(1)}
                </Text>
                <Text style={styles.voteCount}>
                  ({data.vote_count.toLocaleString()})
                </Text>
                <Pressable
                  onPress={() => { setReviewFilter(null); setReviewTab(reviews.length > 0 ? "tmdb" : "community"); setReviewsVisible(true); }}
                  hitSlop={8}
                  style={({ pressed }) => [styles.reviewBubbleBtn, { opacity: pressed ? 0.7 : 1 }]}
                >
                  <Ionicons name="chatbubble-ellipses-outline" size={16} color={Colors.dark.tint} />
                  <Text style={styles.reviewBubbleCount}>{reviews.length + communityReviews.length}</Text>
                </Pressable>
                <View style={styles.thumbsRow}>
                  <Pressable
                    onPress={handleThumbsUp}
                    hitSlop={8}
                    style={({ pressed }) => [styles.thumbBtn, preference === "liked" && styles.thumbActive, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Ionicons
                      name={preference === "liked" ? "thumbs-up" : "thumbs-up-outline"}
                      size={16}
                      color={preference === "liked" ? Colors.dark.accentGreen : Colors.dark.textMuted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={handleThumbsDown}
                    hitSlop={8}
                    style={({ pressed }) => [styles.thumbBtn, preference === "disliked" && styles.thumbActiveDown, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Ionicons
                      name={preference === "disliked" ? "thumbs-down" : "thumbs-down-outline"}
                      size={16}
                      color={preference === "disliked" ? Colors.dark.accentRed : Colors.dark.textMuted}
                    />
                  </Pressable>
                  <Pressable
                    onPress={handleSkull}
                    hitSlop={8}
                    style={({ pressed }) => [styles.thumbBtn, isHidden && styles.thumbActiveHidden, { opacity: pressed ? 0.7 : 1 }]}
                  >
                    <MaterialCommunityIcons
                      name={isHidden ? "skull-crossbones" : "skull-crossbones-outline"}
                      size={16}
                      color={isHidden ? "#FF9800" : Colors.dark.textMuted}
                    />
                  </Pressable>
                </View>
              </View>
              {director && (
                <Text style={styles.director}>Dir. {director.name}</Text>
              )}
            </View>
          </View>

          {tagline ? (
            <Text style={styles.tagline}>"{tagline}"</Text>
          ) : null}

          <View style={styles.genreRow}>
            {originalLangName && (
              <View style={styles.langBadge}>
                <Text style={styles.langBadgeText}>🌐 {originalLangName}</Text>
              </View>
            )}
            {genres.map((g) => (
              <Pressable
                key={g.id}
                onPress={() => router.push({
                  pathname: "/genre",
                  params: { genreId: String(g.id), genreName: g.name, mediaType: type },
                })}
                style={({ pressed }) => [styles.genreBadge, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Text style={styles.genreText}>{g.name}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={[styles.overview, isTablet && { fontSize: 15, lineHeight: 24 }]}>{data.overview}</Text>

          {trailer && (
            <View style={styles.trailerSection}>
              <Text style={styles.sectionTitle}>Trailer</Text>
              {Platform.OS === "web" && showTrailer ? (
                <View style={styles.trailerContainer}>
                  <View style={styles.trailerHeader}>
                    <Text style={styles.trailerLabel} numberOfLines={1}>
                      {trailer.name || "Official Trailer"}
                    </Text>
                    <Pressable
                      onPress={() => setShowTrailer(false)}
                      hitSlop={8}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    >
                      <Ionicons name="close-circle" size={22} color={Colors.dark.textSecondary} />
                    </Pressable>
                  </View>
                  <View style={styles.trailerWebWrap}>
                    <iframe
                      src={`https://www.youtube.com/embed/${trailer.key}?autoplay=1&rel=0&modestbranding=1`}
                      style={{ width: "100%", height: "100%", border: "none" } as any}
                      allow="autoplay; encrypted-media; fullscreen"
                      allowFullScreen
                    />
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => {
                    if (Platform.OS === "web") {
                      setShowTrailer(true);
                    } else {
                      const ytAppUrl = Platform.OS === "ios"
                        ? `youtube://www.youtube.com/watch?v=${trailer.key}`
                        : `vnd.youtube:${trailer.key}`;
                      Linking.canOpenURL(ytAppUrl).then((supported) => {
                        if (supported) {
                          Linking.openURL(ytAppUrl);
                        } else {
                          Linking.openURL(`https://www.youtube.com/watch?v=${trailer.key}`);
                        }
                      });
                    }
                  }}
                  style={({ pressed }) => [
                    styles.trailerThumbnailBtn,
                    isTablet && { maxWidth: 500 },
                    { opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <Image
                    source={{ uri: `https://img.youtube.com/vi/${trailer.key}/hqdefault.jpg` }}
                    style={styles.trailerThumbnail}
                    contentFit="cover"
                  />
                  <LinearGradient
                    colors={["transparent", "rgba(0,0,0,0.55)"]}
                    style={StyleSheet.absoluteFill}
                  />
                  <View style={styles.trailerPlayOverlay}>
                    <View style={styles.trailerPlayBtn}>
                      <Ionicons name="play" size={26} color="#FFF" style={{ marginLeft: 3 }} />
                    </View>
                  </View>
                  {trailer.name ? (
                    <Text style={styles.trailerThumbnailLabel} numberOfLines={1}>
                      {trailer.name}
                    </Text>
                  ) : null}
                </Pressable>
              )}
            </View>
          )}

          {upcomingEpisode && (
            <UpcomingEpisodeBanner episode={upcomingEpisode} />
          )}

          <View style={styles.inlineProviders}>
            <Text style={styles.inlineProvidersTitle}>Where to Watch</Text>
            <View style={styles.sectionContent}>
              {watchProviders ? (
                <>
                  <ProviderSection title="Streaming" providers={watchProviders.flatrate || []} type="stream" tmdbLink={watchProviders.link} contentTitle={title} mediaType={type} titleId={id} />
                  <ProviderSection title="Free with Ads" providers={watchProviders.ads || []} type="ads" tmdbLink={watchProviders.link} contentTitle={title} mediaType={type} titleId={id} />
                  <ProviderSection title="Free" providers={watchProviders.free || []} type="free" tmdbLink={watchProviders.link} contentTitle={title} mediaType={type} titleId={id} />
                  <ProviderSection title="Rent" providers={watchProviders.rent || []} type="rent" tmdbLink={watchProviders.link} contentTitle={title} mediaType={type} priceMap={priceMap} titleId={id} showPricingButton={!pricingEnabled || isPricesLoading} onShowPricing={() => setPricingEnabled(true)} pricingLoading={isPricesLoading} />
                  <ProviderSection title="Buy" providers={watchProviders.buy || []} type="buy" tmdbLink={watchProviders.link} contentTitle={title} mediaType={type} priceMap={priceMap} titleId={id} showPricingButton={!pricingEnabled || isPricesLoading} onShowPricing={() => setPricingEnabled(true)} pricingLoading={isPricesLoading} />
                  {!watchProviders.flatrate?.length &&
                    !watchProviders.rent?.length &&
                    !watchProviders.buy?.length &&
                    !watchProviders.ads?.length &&
                    !watchProviders.free?.length && tvNetworks.length > 0 && (
                      <View style={styles.networkFallback}>
                        <Text style={styles.networkFallbackLabel}>Airs on</Text>
                        <View style={styles.networkList}>
                          {tvNetworks.map((n) => (
                            <View key={n.name} style={styles.networkBadge}>
                              {n.logo_path && (
                                <Image
                                  source={{ uri: `https://image.tmdb.org/t/p/w92${n.logo_path}` }}
                                  style={styles.networkLogo}
                                  contentFit="contain"
                                />
                              )}
                              <Text style={styles.networkName}>{n.name}</Text>
                            </View>
                          ))}
                        </View>
                      </View>
                    )}
                  {!watchProviders.flatrate?.length &&
                    !watchProviders.rent?.length &&
                    !watchProviders.buy?.length &&
                    !watchProviders.ads?.length &&
                    !watchProviders.free?.length && tvNetworks.length === 0 && (
                      <View style={styles.noProvidersFallback}>
                        <Ionicons name={isMovie ? "film-outline" : "tv-outline"} size={24} color={Colors.dark.textMuted} />
                        <Text style={styles.noProviderText}>
                          {isMovie && movieStatus === "Released"
                            ? "Not yet available for streaming. May still be in theaters."
                            : isMovie
                            ? "Streaming info not yet available"
                            : "No streaming info available for your region"}
                        </Text>
                        <View style={styles.fallbackActions}>
                          {movieHomepage ? (
                            <Pressable
                              onPress={() => Linking.openURL(movieHomepage)}
                              style={({ pressed }) => [styles.fallbackBtn, { opacity: pressed ? 0.7 : 1 }]}
                            >
                              <Ionicons name="globe-outline" size={16} color={Colors.dark.accent} />
                              <Text style={styles.fallbackBtnText}>Official Site</Text>
                            </Pressable>
                          ) : null}
                          <Pressable
                            onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(title)}+where+to+watch`)}
                            style={({ pressed }) => [styles.fallbackBtn, { opacity: pressed ? 0.7 : 1 }]}
                          >
                            <Ionicons name="search-outline" size={16} color={Colors.dark.accent} />
                            <Text style={styles.fallbackBtnText}>Search Availability</Text>
                          </Pressable>
                          {isMovie && movieStatus === "Released" && (
                            <Pressable
                              onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(title)}+showtimes+near+me`)}
                              style={({ pressed }) => [styles.fallbackBtn, { opacity: pressed ? 0.7 : 1 }]}
                            >
                              <Ionicons name="location-outline" size={16} color={Colors.dark.accent} />
                              <Text style={styles.fallbackBtnText}>Find Showtimes</Text>
                            </Pressable>
                          )}
                        </View>
                      </View>
                    )}
                </>
              ) : tvNetworks.length > 0 ? (
                <View style={styles.networkFallback}>
                  <Text style={styles.networkFallbackLabel}>Airs on</Text>
                  <View style={styles.networkList}>
                    {tvNetworks.map((n) => (
                      <View key={n.name} style={styles.networkBadge}>
                        {n.logo_path && (
                          <Image
                            source={{ uri: `https://image.tmdb.org/t/p/w92${n.logo_path}` }}
                            style={styles.networkLogo}
                            contentFit="contain"
                          />
                        )}
                        <Text style={styles.networkName}>{n.name}</Text>
                      </View>
                    ))}
                  </View>
                  <Text style={styles.noProviderText}>
                    Streaming availability info not yet available
                  </Text>
                </View>
              ) : (
                <View style={styles.noProvidersFallback}>
                  <Ionicons name={isMovie ? "film-outline" : "tv-outline"} size={24} color={Colors.dark.textMuted} />
                  <Text style={styles.noProviderText}>
                    {isMovie && movieStatus === "Released"
                      ? "Not yet available for streaming. May still be in theaters."
                      : isMovie
                      ? "Streaming info not yet available"
                      : "No streaming info available for your region"}
                  </Text>
                  <View style={styles.fallbackActions}>
                    {movieHomepage ? (
                      <Pressable
                        onPress={() => Linking.openURL(movieHomepage)}
                        style={({ pressed }) => [styles.fallbackBtn, { opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Ionicons name="globe-outline" size={16} color={Colors.dark.accent} />
                        <Text style={styles.fallbackBtnText}>Official Site</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(title)}+where+to+watch`)}
                      style={({ pressed }) => [styles.fallbackBtn, { opacity: pressed ? 0.7 : 1 }]}
                    >
                      <Ionicons name="search-outline" size={16} color={Colors.dark.accent} />
                      <Text style={styles.fallbackBtnText}>Search Availability</Text>
                    </Pressable>
                    {isMovie && movieStatus === "Released" && (
                      <Pressable
                        onPress={() => Linking.openURL(`https://www.google.com/search?q=${encodeURIComponent(title)}+showtimes+near+me`)}
                        style={({ pressed }) => [styles.fallbackBtn, { opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Ionicons name="location-outline" size={16} color={Colors.dark.accent} />
                        <Text style={styles.fallbackBtnText}>Find Showtimes</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>


        {!isMovie && tvSeasons.length > 0 && episodes && (
          <WatchProgressSection
            showId={data.id}
            seasons={tvSeasons}
            totalEpisodes={episodes}
          />
        )}

        {cast.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Cast</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16 }}
            >
              {cast.map((c) => (
                <CastItem
                  key={c.id}
                  id={c.id}
                  name={c.name}
                  character={c.character}
                  profilePath={c.profile_path}
                />
              ))}
            </ScrollView>
          </View>
        )}

        {hasMusicCrew && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Music & Soundtrack</Text>
            <View style={styles.soundtrackBtns}>
              <Pressable
                onPress={() => Linking.openURL(`https://open.spotify.com/search/${encodeURIComponent(title + " soundtrack")}`)}
                style={({ pressed }) => [styles.soundtrackBtn, { backgroundColor: "#1DB954", opacity: pressed ? 0.7 : 1 }]}
              >
                <FontAwesome name="spotify" size={28} color="#fff" />
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL(`https://music.apple.com/search?term=${encodeURIComponent(title + " soundtrack")}`)}
                style={({ pressed }) => [styles.soundtrackBtn, { backgroundColor: "#FC3C44", opacity: pressed ? 0.7 : 1 }]}
              >
                <FontAwesome name="apple" size={28} color="#fff" />
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL(`https://music.youtube.com/search?q=${encodeURIComponent(title + " soundtrack")}`)}
                style={({ pressed }) => [styles.soundtrackBtn, { backgroundColor: "#FF0000", opacity: pressed ? 0.7 : 1 }]}
              >
                <FontAwesome name="youtube-play" size={28} color="#fff" />
              </Pressable>
            </View>
          </View>
        )}

        {recommendations.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>You Might Also Like</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16 }}
            >
              {recommendations.map((rec) => (
                <PosterCard
                  key={rec.id}
                  item={rec}
                  size="small"
                  onPress={() => {
                    const recType = getMediaType(rec);
                    router.push({
                      pathname: "/detail/[type]/[id]",
                      params: { type: recType, id: String(rec.id) },
                    });
                  }}
                />
              ))}
            </ScrollView>
          </View>
        )}
      </ScrollView>

      {/* Fixed overlay for back button and action buttons — outside ScrollView so touches are never blocked */}
      <View style={[styles.headerOverlay, { pointerEvents: "box-none" }]}>
        <Pressable
          onPress={() => router.canGoBack() ? router.back() : router.replace("/")}
          style={[styles.backBtn, { top: insets.top + webTopInset + 8 }]}
          hitSlop={12}
        >
          <Ionicons name="chevron-back" size={24} color="#FFF" />
        </Pressable>

        <View style={[styles.rightBtns, { top: insets.top + webTopInset + 8 }]}>
          <Pressable
            testID="watched-btn"
            onPress={() => setRatingModalVisible(true)}
            style={styles.actionBtn}
            hitSlop={12}
          >
            <Ionicons
              name={watchedEntry ? "eye" : "eye-outline"}
              size={22}
              color={watchedEntry ? Colors.dark.accentGreen : "#FFF"}
            />
            {watchedEntry && (
              <View style={styles.ratingBadge}>
                <Text style={styles.ratingBadgeText}>{watchedEntry.rating}</Text>
              </View>
            )}
          </Pressable>
          <Pressable
            onPress={toggleWatchlist}
            style={styles.actionBtn}
            hitSlop={12}
          >
            <Ionicons
              name={inWatchlist ? "bookmark" : "bookmark-outline"}
              size={22}
              color={inWatchlist ? Colors.dark.accent : "#FFF"}
            />
          </Pressable>
          <Pressable
            onPress={() => {
              if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (activeReminder) {
                Alert.alert(
                  "Watch Reminder",
                  `Reminder set for ${new Date(activeReminder.scheduledFor).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`,
                  [
                    { text: "Cancel Reminder", style: "destructive", onPress: handleReminderCancel },
                    { text: "Keep", style: "cancel" },
                  ],
                );
              } else {
                setReminderModalVisible(true);
              }
            }}
            style={styles.actionBtn}
            hitSlop={12}
          >
            <Ionicons
              name={activeReminder ? "alarm" : "alarm-outline"}
              size={22}
              color={activeReminder ? Colors.dark.accent : "#FFF"}
            />
          </Pressable>
          <Pressable
            onPress={handleShare}
            style={styles.actionBtn}
            hitSlop={12}
          >
            <Ionicons name="share-outline" size={22} color="#FFF" />
          </Pressable>
        </View>
      </View>

      <RatingModal
        visible={ratingModalVisible}
        title={title}
        currentRating={watchedEntry?.rating}
        onSubmit={handleRatingSubmit}
        onRemove={watchedEntry ? handleRemoveWatched : undefined}
        onClose={() => setRatingModalVisible(false)}
      />

      <AchievementModal
        achievement={celebrationAchievement}
        visible={!!celebrationAchievement}
        onClose={handleCelebrationClose}
      />

      <Modal visible={showHideDialog} transparent animationType="fade" onRequestClose={() => setShowHideDialog(false)}>
        <View style={styles.hideDialogOverlay}>
          <View style={styles.hideDialogBox}>
            <View style={styles.hideDialogIconRow}>
              <MaterialCommunityIcons name="skull-crossbones" size={40} color="#FF9800" />
            </View>
            <Text style={styles.hideDialogTitle}>Hide from Discovery</Text>
            <Text style={styles.hideDialogBody}>
              This will remove this title from your landing page. The show will still show up in searches. Remember my choice?
            </Text>
            <View style={styles.hideDialogButtons}>
              <Pressable
                style={({ pressed }) => [styles.hideDialogBtn, styles.hideDialogBtnNo, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => handleHideDialogAction(false)}
              >
                <Text style={styles.hideDialogBtnTextNo}>No</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.hideDialogBtn, styles.hideDialogBtnYes, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => handleHideDialogAction(true)}
              >
                <Text style={styles.hideDialogBtnTextYes}>Yes</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* High-rating share prompt */}
      <Modal
        visible={showHighRatingShare}
        transparent
        animationType="fade"
        onRequestClose={() => setShowHighRatingShare(false)}
      >
        <Pressable style={styles.highRatingOverlay} onPress={() => setShowHighRatingShare(false)}>
          <Pressable style={styles.highRatingCard} onPress={() => {}}>
            <Text style={styles.highRatingEmoji}>🌟</Text>
            <Text style={styles.highRatingTitle}>Wow!</Text>
            <Text style={styles.highRatingSubtitle}>You really liked this one!</Text>
            <Text style={styles.highRatingBody}>Want to share it with someone?</Text>
            <View style={styles.highRatingButtons}>
              <Pressable
                style={({ pressed }) => [styles.highRatingBtn, styles.highRatingBtnNo, { opacity: pressed ? 0.7 : 1 }]}
                onPress={() => setShowHighRatingShare(false)}
              >
                <Text style={styles.highRatingBtnNoText}>Not Now</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.highRatingBtn, styles.highRatingBtnYes, { opacity: pressed ? 0.7 : 1 }]}
                onPress={async () => {
                  await handleShare();
                  setShowHighRatingShare(false);
                }}
              >
                <Ionicons name="share-outline" size={16} color="#fff" style={{ marginRight: 6 }} />
                <Text style={styles.highRatingBtnYesText}>Yes, Share!</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={reviewsVisible} animationType="slide" transparent onRequestClose={() => setReviewsVisible(false)}>
        <Pressable style={styles.reviewModalOverlay} onPress={() => setReviewsVisible(false)}>
          <Pressable style={[styles.reviewModalContent, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
            <View style={styles.reviewModalHandle} />
            <View style={styles.reviewModalHeader}>
              <Text style={styles.reviewModalTitle}>Reviews</Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Pressable onPress={() => { setWriteReviewVisible(true); }} hitSlop={8} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
                  <Ionicons name="create-outline" size={22} color={Colors.dark.tint} />
                </Pressable>
                <Pressable onPress={() => setReviewsVisible(false)} hitSlop={8}>
                  <Ionicons name="close" size={24} color={Colors.dark.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.reviewTabRow}>
              <Pressable onPress={() => setReviewTab("tmdb")} style={[styles.reviewTabBtn, reviewTab === "tmdb" && styles.reviewTabBtnActive]}>
                <Text style={[styles.reviewTabText, reviewTab === "tmdb" && styles.reviewTabTextActive]}>TMDB ({reviews.length})</Text>
              </Pressable>
              <Pressable onPress={() => setReviewTab("community")} style={[styles.reviewTabBtn, reviewTab === "community" && styles.reviewTabBtnActive]}>
                <Text style={[styles.reviewTabText, reviewTab === "community" && styles.reviewTabTextActive]}>Community ({communityReviews.length})</Text>
              </Pressable>
            </View>

            {reviewTab === "tmdb" && (
              <>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.reviewFilterRow}
                >
                  <Pressable
                    onPress={() => setReviewFilter(null)}
                    style={[styles.reviewFilterChip, reviewFilter === null && styles.reviewFilterChipActive]}
                  >
                    <Text style={[styles.reviewFilterText, reviewFilter === null && styles.reviewFilterTextActive]}>
                      All ({reviews.length})
                    </Text>
                  </Pressable>
                  {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((level) => {
                    const count = reviews.filter((r) => {
                      const rt = r.author_details.rating;
                      return rt !== null && Math.round(rt) === level;
                    }).length;
                    if (count === 0) return null;
                    return (
                      <Pressable
                        key={level}
                        onPress={() => setReviewFilter(level)}
                        style={[styles.reviewFilterChip, reviewFilter === level && styles.reviewFilterChipActive]}
                      >
                        <Ionicons name="star" size={11} color={reviewFilter === level ? "#FFF" : Colors.dark.textMuted} />
                        <Text style={[styles.reviewFilterText, reviewFilter === level && styles.reviewFilterTextActive]}>
                          {level}/10 ({count})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <FlatList
                  data={reviews.filter((r) => {
                    if (reviewFilter === null) return true;
                    const rt = r.author_details.rating;
                    return rt !== null && Math.round(rt) === reviewFilter;
                  })}
                  keyExtractor={(item) => item.id}
                  renderItem={({ item: review }) => {
                    const reviewRating = review.author_details.rating;
                    const scaledRating = reviewRating !== null ? Math.round(reviewRating) : null;
                    const dateStr = new Date(review.created_at).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
                    return (
                      <View style={styles.reviewCard}>
                        <View style={styles.reviewCardHeader}>
                          <View style={styles.reviewAuthorWrap}>
                            {review.author_details.avatar_path ? (
                              <Image
                                source={{ uri: review.author_details.avatar_path.startsWith("/http") ? review.author_details.avatar_path.slice(1) : `https://image.tmdb.org/t/p/w45${review.author_details.avatar_path}` }}
                                style={styles.reviewAvatar}
                                contentFit="cover"
                              />
                            ) : (
                              <View style={[styles.reviewAvatar, styles.reviewAvatarPlaceholder]}>
                                <Ionicons name="person" size={14} color={Colors.dark.textMuted} />
                              </View>
                            )}
                            <View>
                              <Text style={styles.reviewAuthor}>{review.author}</Text>
                              <Text style={styles.reviewDate}>{dateStr}</Text>
                            </View>
                          </View>
                          {scaledRating !== null && (
                            <View style={styles.reviewRatingBadge}>
                              <Ionicons name="star" size={12} color={getRatingColor(reviewRating!)} />
                              <Text style={[styles.reviewRatingText, { color: getRatingColor(reviewRating!) }]}>
                                {scaledRating}/10
                              </Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.reviewContent} numberOfLines={8}>{review.content.replace(/<[^>]*>/g, "").replace(/\n{3,}/g, "\n\n")}</Text>
                      </View>
                    );
                  }}
                  contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}
                  showsVerticalScrollIndicator={false}
                  ListEmptyComponent={
                    <View style={styles.reviewEmpty}>
                      <Ionicons name="chatbubble-outline" size={32} color={Colors.dark.textMuted} />
                      <Text style={styles.reviewEmptyText}>No TMDB reviews yet</Text>
                    </View>
                  }
                />
              </>
            )}

            {reviewTab === "community" && (
              <FlatList
                data={communityReviews}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item: review }) => {
                  const isOwn = review.deviceId === deviceId;
                  const dateStr = new Date(review.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
                  return (
                    <View style={styles.reviewCard}>
                      <View style={styles.reviewCardHeader}>
                        <View style={styles.reviewAuthorWrap}>
                          <View style={[styles.reviewAvatar, styles.reviewAvatarPlaceholder, { backgroundColor: Colors.dark.tint + "30" }]}>
                            <Ionicons name="person" size={14} color={Colors.dark.tint} />
                          </View>
                          <View>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                              <Text style={styles.reviewAuthor}>{review.displayName}</Text>
                              {isOwn && <Text style={styles.reviewOwnBadge}>You</Text>}
                            </View>
                            <Text style={styles.reviewDate}>{dateStr}</Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          {review.rating !== null && (
                            <View style={styles.reviewRatingBadge}>
                              <Ionicons name="star" size={12} color={getRatingColor(review.rating)} />
                              <Text style={[styles.reviewRatingText, { color: getRatingColor(review.rating) }]}>
                                {review.rating}/10
                              </Text>
                            </View>
                          )}
                          <Pressable
                            onPress={async () => {
                              const ratingText = review.rating ? ` — ${review.rating}/10 ⭐` : "";
                              const shareText = `"${review.content}"\n\n— ${review.displayName}${ratingText}\n\nReview of ${title} on StreamWise`;
                              if (Platform.OS === "web") {
                                try { await navigator.clipboard.writeText(shareText); } catch {}
                              } else {
                                await Share.share({ message: shareText });
                              }
                            }}
                            hitSlop={8}
                          >
                            <Ionicons name="share-outline" size={16} color={Colors.dark.textMuted} />
                          </Pressable>
                          {isOwn && (
                            <Pressable
                              onPress={() => {
                                Alert.alert("Delete Review", "Remove your review?", [
                                  { text: "Cancel", style: "cancel" },
                                  { text: "Delete", style: "destructive", onPress: () => deleteReviewMutation.mutate(review.id) },
                                ]);
                              }}
                              hitSlop={8}
                            >
                              <Ionicons name="trash-outline" size={16} color={Colors.dark.textMuted} />
                            </Pressable>
                          )}
                        </View>
                      </View>
                      <MentionText text={review.content} style={styles.reviewContent} />
                    </View>
                  );
                }}
                contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 20 }}
                showsVerticalScrollIndicator={false}
                ListHeaderComponent={
                  <Pressable
                    onPress={() => setWriteReviewVisible(true)}
                    style={({ pressed }) => [styles.writeReviewBtn, { opacity: pressed ? 0.9 : 1 }]}
                  >
                    <Ionicons name="create-outline" size={18} color="#FFF" />
                    <Text style={styles.writeReviewBtnText}>Write a Review</Text>
                  </Pressable>
                }
                ListEmptyComponent={
                  <View style={styles.reviewEmpty}>
                    <Ionicons name="chatbubble-outline" size={32} color={Colors.dark.textMuted} />
                    <Text style={styles.reviewEmptyText}>No community reviews yet — be the first!</Text>
                  </View>
                }
              />
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={writeReviewVisible} animationType="slide" transparent onRequestClose={() => setWriteReviewVisible(false)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <Pressable style={styles.reviewModalOverlay} onPress={() => setWriteReviewVisible(false)}>
            <Pressable style={[styles.writeReviewModal, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
              <View style={styles.reviewModalHandle} />
              <View style={styles.reviewModalHeader}>
                <Text style={styles.reviewModalTitle}>Write Review</Text>
                <Pressable onPress={() => setWriteReviewVisible(false)} hitSlop={8}>
                  <Ionicons name="close" size={24} color={Colors.dark.text} />
                </Pressable>
              </View>

              <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
                {!savedDisplayName && (
                  <View>
                    <Text style={styles.writeReviewLabel}>Display Name</Text>
                    <TextInput
                      style={styles.writeReviewInput}
                      value={displayNameInput}
                      onChangeText={setDisplayNameInput}
                      placeholder="Your name"
                      placeholderTextColor={Colors.dark.textMuted}
                      maxLength={50}
                      autoCapitalize="words"
                    />
                  </View>
                )}
                {savedDisplayName && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <Text style={styles.writeReviewLabel}>Posting as</Text>
                    <Text style={{ color: Colors.dark.tint, fontFamily: "Inter_600SemiBold", fontSize: 14 }}>{savedDisplayName}</Text>
                  </View>
                )}

                <View>
                  <Text style={styles.writeReviewLabel}>Rating (optional)</Text>
                  <View style={styles.writeReviewStars}>
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                      <Pressable key={n} onPress={() => setReviewRatingInput(reviewRatingInput === n ? null : n)} hitSlop={4}>
                        <Ionicons
                          name={reviewRatingInput !== null && n <= reviewRatingInput ? "star" : "star-outline"}
                          size={24}
                          color={reviewRatingInput !== null && n <= reviewRatingInput ? getRatingColor(reviewRatingInput) : Colors.dark.textMuted}
                        />
                      </Pressable>
                    ))}
                  </View>
                  {reviewRatingInput !== null && (
                    <Text style={{ color: getRatingColor(reviewRatingInput), fontFamily: "Inter_600SemiBold", fontSize: 13, marginTop: 4 }}>
                      {reviewRatingInput}/10
                    </Text>
                  )}
                </View>

                <View>
                  <Text style={styles.writeReviewLabel}>Your Review</Text>
                  <TextInput
                    style={[styles.writeReviewInput, styles.writeReviewTextArea]}
                    value={reviewText}
                    onChangeText={setReviewText}
                    placeholder="Share your thoughts... Use @name to mention others"
                    placeholderTextColor={Colors.dark.textMuted}
                    multiline
                    maxLength={5000}
                    textAlignVertical="top"
                  />
                  <Text style={{ color: Colors.dark.textMuted, fontSize: 11, fontFamily: "Inter_400Regular", textAlign: "right", marginTop: 4 }}>
                    {reviewText.length}/5000
                  </Text>
                </View>

                <Pressable
                  onPress={async () => {
                    const name = savedDisplayName || displayNameInput.trim();
                    if (!name) {
                      Alert.alert("Name Required", "Please enter a display name.");
                      return;
                    }
                    if (!reviewText.trim()) {
                      Alert.alert("Review Required", "Please write your review.");
                      return;
                    }
                    if (!savedDisplayName) {
                      await setDisplayName(name);
                      setSavedDisplayName(name);
                    }
                    const did = await getDeviceId();
                    submitReviewMutation.mutate({
                      mediaType: type as string,
                      mediaId: Number(id),
                      deviceId: did,
                      displayName: name,
                      rating: reviewRatingInput,
                      content: reviewText.trim(),
                    });
                  }}
                  disabled={submitReviewMutation.isPending}
                  style={({ pressed }) => [styles.submitReviewBtn, { opacity: pressed || submitReviewMutation.isPending ? 0.7 : 1 }]}
                >
                  {submitReviewMutation.isPending ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.submitReviewBtnText}>Submit Review</Text>
                  )}
                </Pressable>
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <ReminderModal
        visible={reminderModalVisible}
        onClose={() => setReminderModalVisible(false)}
        onConfirm={handleReminderSet}
      />
    </View>
  );
}

function ReminderModal({
  visible,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  onConfirm: (date: Date) => void;
}) {
  const insets = useSafeAreaInsets();
  const now = new Date();
  const defaultDate = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const [year, setYear] = useState(defaultDate.getFullYear());
  const [month, setMonth] = useState(defaultDate.getMonth());
  const [day, setDay] = useState(defaultDate.getDate());
  const [hour, setHour] = useState(defaultDate.getHours());
  const [minute, setMinute] = useState(Math.floor(defaultDate.getMinutes() / 15) * 15);

  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const YEARS = Array.from({ length: 3 }, (_, i) => now.getFullYear() + i);
  const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);
  const HOURS = Array.from({ length: 24 }, (_, i) => i);
  const MINUTES = [0, 15, 30, 45];

  const handleConfirm = () => {
    const selectedDate = new Date(year, month, day, hour, minute);
    if (selectedDate <= new Date()) {
      Alert.alert("Invalid Time", "Please select a future date and time.");
      return;
    }
    onConfirm(selectedDate);
  };

  function Picker<T>({ label, values, selected, onSelect, format }: { label: string; values: T[]; selected: T; onSelect: (v: T) => void; format?: (v: T) => string }) {
    return (
      <View style={reminderStyles.pickerCol}>
        <Text style={reminderStyles.pickerLabel}>{label}</Text>
        <ScrollView style={reminderStyles.pickerScroll} showsVerticalScrollIndicator={false}>
          {values.map((v) => (
            <Pressable
              key={String(v)}
              onPress={() => onSelect(v)}
              style={[reminderStyles.pickerItem, selected === v && reminderStyles.pickerItemActive]}
            >
              <Text style={[reminderStyles.pickerItemText, selected === v && reminderStyles.pickerItemTextActive]}>
                {format ? format(v) : String(v)}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={reminderStyles.overlay} onPress={onClose}>
        <Pressable style={[reminderStyles.sheet, { paddingBottom: insets.bottom + 16 }]} onPress={() => {}}>
          <View style={reminderStyles.handle} />
          <Text style={reminderStyles.title}>Set Watch Reminder</Text>
          <Text style={reminderStyles.subtitle}>Pick a date and time to be reminded</Text>
          <View style={reminderStyles.pickersRow}>
            <Picker label="Month" values={MONTHS} selected={MONTHS[month]} onSelect={(v) => setMonth(MONTHS.indexOf(v))} />
            <Picker label="Day" values={DAYS} selected={day} onSelect={setDay} />
            <Picker label="Year" values={YEARS} selected={year} onSelect={setYear} />
            <Picker label="Hour" values={HOURS} selected={hour} onSelect={setHour} format={(v) => {
              const h = v as number;
              if (h === 0) return "12 AM";
              if (h < 12) return `${h} AM`;
              if (h === 12) return "12 PM";
              return `${h - 12} PM`;
            }} />
            <Picker label="Min" values={MINUTES} selected={minute} onSelect={setMinute} format={(v) => String(v as number).padStart(2, "0")} />
          </View>
          <View style={reminderStyles.actions}>
            <Pressable onPress={onClose} style={reminderStyles.cancelBtn}>
              <Text style={reminderStyles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable onPress={handleConfirm} style={reminderStyles.confirmBtn}>
              <Ionicons name="alarm" size={16} color="#FFF" style={{ marginRight: 6 }} />
              <Text style={reminderStyles.confirmBtnText}>Set Reminder</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const reminderStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.dark.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dark.border,
    alignSelf: "center",
    marginBottom: 16,
  },
  title: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    marginBottom: 4,
  },
  subtitle: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginBottom: 16,
  },
  pickersRow: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 20,
  },
  pickerCol: {
    flex: 1,
    alignItems: "center",
  },
  pickerLabel: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  pickerScroll: {
    height: 150,
    width: "100%",
  },
  pickerItem: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: "center",
  },
  pickerItemActive: {
    backgroundColor: Colors.dark.tint,
  },
  pickerItemText: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  pickerItemTextActive: {
    color: "#FFF",
    fontFamily: "Inter_700Bold",
  },
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  cancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    justifyContent: "center",
    alignItems: "center",
  },
  cancelBtnText: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  confirmBtn: {
    flex: 2,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.dark.tint,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  confirmBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
});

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
  backdropWrap: {
    height: 300,
    width: "100%",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  backdropGradient: {
    ...StyleSheet.absoluteFillObject,
  },
  headerOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
  },
  backBtn: {
    position: "absolute",
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  rightBtns: {
    position: "absolute",
    right: 16,
    flexDirection: "row",
    gap: 8,
    zIndex: 10,
  },
  actionBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  ratingBadge: {
    position: "absolute",
    bottom: -2,
    right: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: Colors.dark.accentGreen,
    justifyContent: "center",
    alignItems: "center",
  },
  ratingBadgeText: {
    color: "#FFF",
    fontSize: 9,
    fontFamily: "Inter_700Bold",
  },
  infoSection: {
    paddingHorizontal: 16,
    marginTop: -40,
  },
  posterRow: {
    flexDirection: "row",
    gap: 14,
  },
  poster: {
    width: 110,
    height: 165,
    borderRadius: 12,
  },
  metaCol: {
    flex: 1,
    justifyContent: "flex-end",
    gap: 4,
  },
  title: {
    color: "#FFF",
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    lineHeight: 26,
  },
  metaRow: {
    flexDirection: "row",
    gap: 12,
    flexWrap: "wrap",
  },
  metaText: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  ratingVal: {
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  voteCount: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  director: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    marginTop: 2,
  },
  tagline: {
    color: Colors.dark.tintLight,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    fontStyle: "italic",
    marginTop: 16,
    textAlign: "center",
  },
  genreRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 12,
  },
  genreBadge: {
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  genreText: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  langBadge: {
    backgroundColor: "rgba(245,158,11,0.15)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(245,158,11,0.4)",
  },
  langBadgeText: {
    color: "#F59E0B",
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  trailerSection: {
    marginTop: 28,
  },
  trailerThumbnailBtn: {
    marginTop: 12,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000",
    aspectRatio: 16 / 9,
    width: "100%",
  },
  trailerThumbnail: {
    width: "100%",
    height: "100%",
  },
  trailerPlayOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
  },
  trailerPlayBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "rgba(220,0,0,0.88)",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 8,
  },
  trailerThumbnailLabel: {
    position: "absolute",
    bottom: 10,
    left: 12,
    right: 12,
    color: "#FFF",
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  trailerContainer: {
    marginTop: 12,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  trailerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.dark.surface,
  },
  trailerLabel: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
    marginRight: 8,
  },
  trailerWebWrap: {
    width: "100%",
    aspectRatio: 16 / 9,
  },
  overview: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 22,
    marginTop: 16,
  },
  section: {
    marginTop: 28,
  },
  sectionTitle: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  sectionContent: {
    paddingHorizontal: 16,
  },
  noProviders: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 20,
  },
  noProvidersFallback: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 20,
  },
  fallbackActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 4,
    justifyContent: "center",
  },
  fallbackBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.dark.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  fallbackBtnText: {
    color: Colors.dark.accent,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  noProviderText: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  thumbsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginLeft: 10,
  },
  thumbBtn: {
    padding: 4,
    borderRadius: 12,
  },
  thumbActive: {
    backgroundColor: "rgba(76,175,80,0.15)",
  },
  thumbActiveDown: {
    backgroundColor: "rgba(239,83,80,0.15)",
  },
  thumbActiveHidden: {
    backgroundColor: "rgba(255,152,0,0.15)",
  },
  hideDialogOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  hideDialogBox: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
    gap: 12,
  },
  hideDialogIconRow: {
    marginBottom: 4,
  },
  hideDialogTitle: {
    color: Colors.dark.text,
    fontSize: 17,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
  },
  hideDialogBody: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 20,
  },
  hideDialogButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
    width: "100%",
  },
  hideDialogBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  hideDialogBtnNo: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  hideDialogBtnYes: {
    backgroundColor: "#FF9800",
  },
  hideDialogBtnTextNo: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  hideDialogBtnTextYes: {
    color: "#000",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  inlineProviders: {
    marginTop: 16,
    backgroundColor: "#000000",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  inlineProvidersTitle: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
  },
  networkFallback: {
    gap: 8,
  },
  networkFallbackLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  networkList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  networkBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surface,
    borderRadius: 10,
    padding: 8,
    gap: 8,
  },
  networkLogo: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  networkName: {
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  soundtrackBtns: {
    flexDirection: "row",
    paddingHorizontal: 16,
    gap: 12,
  },
  soundtrackBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
  },
  reviewBubbleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: Colors.dark.tint + "20",
  },
  reviewBubbleCount: {
    color: Colors.dark.tint,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  reviewModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  reviewModalContent: {
    backgroundColor: Colors.dark.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "90%",
    flex: 1,
  },
  reviewModalHandle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.dark.border,
    alignSelf: "center",
    marginTop: 10,
    marginBottom: 4,
  },
  reviewModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  reviewModalTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  reviewFilterRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  reviewFilterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  reviewFilterChipActive: {
    backgroundColor: Colors.dark.tint,
    borderColor: Colors.dark.tint,
  },
  reviewFilterText: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  reviewFilterTextActive: {
    color: "#FFF",
  },
  reviewCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  reviewCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  reviewAuthorWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
  },
  reviewAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  reviewAvatarPlaceholder: {
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  reviewAuthor: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  reviewDate: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  reviewRatingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  reviewRatingText: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  reviewContent: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
  },
  reviewEmpty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    gap: 10,
  },
  reviewEmptyText: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
  },
  reviewTabRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border,
  },
  reviewTabBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  reviewTabBtnActive: {
    borderBottomColor: Colors.dark.tint,
  },
  reviewTabText: {
    color: Colors.dark.textMuted,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  reviewTabTextActive: {
    color: Colors.dark.tint,
    fontFamily: "Inter_600SemiBold",
  },
  reviewOwnBadge: {
    color: Colors.dark.tint,
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    backgroundColor: Colors.dark.tint + "20",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  writeReviewBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.dark.tint,
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 16,
  },
  writeReviewBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  writeReviewModal: {
    backgroundColor: Colors.dark.background,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "80%",
  },
  writeReviewLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
  },
  writeReviewInput: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  writeReviewTextArea: {
    minHeight: 120,
    textAlignVertical: "top",
  },
  writeReviewStars: {
    flexDirection: "row",
    gap: 4,
  },
  submitReviewBtn: {
    backgroundColor: Colors.dark.tint,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  submitReviewBtnText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  highRatingOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 28,
  },
  highRatingCard: {
    backgroundColor: "#1C1C2E",
    borderRadius: 24,
    paddingVertical: 32,
    paddingHorizontal: 28,
    alignItems: "center",
    width: "100%",
    borderWidth: 1,
    borderColor: "#2A2A3E",
    shadowColor: "#6366F1",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 14,
  },
  highRatingEmoji: {
    fontSize: 52,
    marginBottom: 12,
  },
  highRatingTitle: {
    color: "#FFFFFF",
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
    textAlign: "center",
  },
  highRatingSubtitle: {
    color: "#C7C7D6",
    fontSize: 17,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 8,
    textAlign: "center",
  },
  highRatingBody: {
    color: "#8E8E9E",
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginBottom: 28,
    lineHeight: 22,
  },
  highRatingButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  highRatingBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  highRatingBtnNo: {
    backgroundColor: "#2A2A3E",
  },
  highRatingBtnNoText: {
    color: "#8E8E9E",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  highRatingBtnYes: {
    backgroundColor: Colors.dark.tint,
  },
  highRatingBtnYesText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
