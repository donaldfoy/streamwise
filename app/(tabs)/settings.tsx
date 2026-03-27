import { useState, useCallback, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  Switch,
  Modal,
  Animated,
  TextInput,
  ActivityIndicator,
  Linking,
  Alert,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import * as Haptics from "expo-haptics";
import {
  STREAMING_SERVICES,
  StreamingService,
  getSelectedServices,
  setSelectedServices,
  getProviderLogoUrl,
} from "@/lib/streaming-services";
import { isPriceDropEnabled, setPriceDropEnabled } from "@/lib/price-drop-notifications";
import { getAllAchievementStatuses, AchievementStatus, getUnlockedCount } from "@/lib/achievements";
import { getStreak, StreakData } from "@/lib/streaks";
import { requestNotificationPermission } from "@/lib/achievement-notifications";
import { MedalBadge } from "@/components/MedalBadge";
import Constants from "expo-constants";
import {
  isSyncEnabled,
  getSyncCode,
  enableSync,
  linkDevice,
  disableSync,
  syncNow,
  getLastSyncTime,
} from "@/lib/sync";
import Colors from "@/constants/colors";
import {
  PREFERENCE_GENRES,
  PREFERENCE_ERAS,
  getBlockedGenres,
  toggleBlockedGenre,
  getEnglishOnly,
  setEnglishOnly,
  getPreferredEras,
  togglePreferredEra,
  getContentTypeBias,
  setContentTypeBias,
  resetRecommendationSignals,
  ContentTypeBias,
} from "@/lib/preferences";
import { resetAchievements } from "@/lib/achievements";
import { getDeviceId, getDisplayName as getStoredDisplayName, setDisplayName as saveDisplayName } from "@/lib/device-identity";
import { getApiUrl } from "@/lib/query-client";

function ServiceCard({
  service,
  selected,
  onToggle,
}: {
  service: StreamingService;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      style={({ pressed }) => [
        styles.serviceCard,
        selected && styles.serviceCardSelected,
        { opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <Image
        source={{ uri: getProviderLogoUrl(service.logoPath) }}
        style={styles.serviceLogo}
        contentFit="cover"
        transition={200}
      />
      <Text style={styles.serviceName} numberOfLines={2}>{service.name}</Text>
      {selected && (
        <View style={styles.checkBadge}>
          <Ionicons name="checkmark" size={12} color="#FFF" />
        </View>
      )}
    </Pressable>
  );
}

function AchievementCard({ status, onPress }: { status: AchievementStatus; onPress?: () => void }) {
  const { achievement, unlocked, progress } = status;
  const progressPercent = achievement.threshold > 0 ? Math.min(100, (progress / achievement.threshold) * 100) : 0;

  const content = (
    <View style={[styles.achievementCard, !unlocked && styles.achievementCardLocked]}>
      <MedalBadge
        icon={achievement.icon}
        color={achievement.color}
        size="small"
        unlocked={unlocked}
      />
      <View style={styles.achievementInfo}>
        <Text style={[styles.achievementTitle, !unlocked && styles.achievementTitleLocked]}>
          {achievement.title}
        </Text>
        <Text style={styles.achievementDesc} numberOfLines={1}>
          {achievement.description}
        </Text>
        {!unlocked && (
          <View style={styles.progressBarWrap}>
            <View style={styles.progressBarBg}>
              <View style={[styles.progressBarFill, { width: `${progressPercent}%`, backgroundColor: achievement.color }]} />
            </View>
            <Text style={styles.progressText}>{progress}/{achievement.threshold}</Text>
          </View>
        )}
      </View>
      {unlocked && (
        <Ionicons name="chevron-forward" size={18} color={Colors.dark.textMuted} />
      )}
    </View>
  );

  if (unlocked && onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        {content}
      </Pressable>
    );
  }
  return content;
}

function AchievementDetailModal({
  status,
  visible,
  onClose,
}: {
  status: AchievementStatus | null;
  visible: boolean;
  onClose: () => void;
}) {
  const spinAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const contentFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible && status) {
      spinAnim.setValue(0);
      scaleAnim.setValue(0.5);
      fadeAnim.setValue(0);
      glowAnim.setValue(0);
      contentFade.setValue(0);

      if (Platform.OS !== "web") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      }

      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 180,
          friction: 14,
          useNativeDriver: true,
        }),
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ]).start(() => {
        Animated.timing(contentFade, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }).start();

        Animated.loop(
          Animated.sequence([
            Animated.timing(glowAnim, {
              toValue: 1,
              duration: 1500,
              useNativeDriver: true,
            }),
            Animated.timing(glowAnim, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ])
        ).start();
      });
    }
  }, [visible, status]);

  if (!status || !status.unlocked) return null;
  const { achievement, unlockedAt } = status;

  const spinInterpolate = spinAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [1, 0.15, 1],
  });

  const formattedDate = unlockedAt
    ? new Date(unlockedAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
    : "";

  const categoryLabel = achievement.category === "watching" ? "Watching"
    : achievement.category === "social" ? "Social"
    : achievement.category === "streak" ? "Streak"
    : "Collection";

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={detailStyles.overlay} onPress={onClose}>
        <Animated.View style={[detailStyles.card, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>
          <Pressable onPress={(e) => e.stopPropagation()} style={detailStyles.cardInner}>
            <LinearGradient
              colors={[achievement.color + "18", "transparent", achievement.color + "0A"] as [string, string, ...string[]]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />

            <View style={[detailStyles.topBar, { backgroundColor: achievement.color }]} />

            <Pressable onPress={onClose} style={detailStyles.closeBtn} hitSlop={12}>
              <Ionicons name="close" size={22} color={Colors.dark.textMuted} />
            </Pressable>

            <View style={detailStyles.categoryPill}>
              <Text style={[detailStyles.categoryText, { color: achievement.color }]}>{categoryLabel}</Text>
            </View>

            <View style={detailStyles.medalContainer}>
              <Animated.View style={[detailStyles.glowRing, {
                borderColor: achievement.color,
                opacity: glowAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.15, 0.45],
                }),
                transform: [{
                  scale: glowAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.15],
                  }),
                }],
              }]} />
              <Animated.View style={{
                transform: [{ scaleX: spinInterpolate as any }],
              }}>
                <MedalBadge
                  icon={achievement.icon}
                  color={achievement.color}
                  size="large"
                  unlocked
                />
              </Animated.View>
            </View>

            <Animated.View style={{ opacity: contentFade, alignItems: "center" }}>
              <Text style={[detailStyles.title, { color: achievement.color }]}>
                {achievement.title}
              </Text>
              <Text style={detailStyles.description}>
                {achievement.description}
              </Text>

              {formattedDate ? (
                <View style={detailStyles.dateRow}>
                  <Ionicons name="calendar-outline" size={14} color={Colors.dark.textMuted} />
                  <Text style={detailStyles.dateText}>Unlocked {formattedDate}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={onClose}
                style={({ pressed }) => [detailStyles.doneBtn, { opacity: pressed ? 0.85 : 1 }]}
              >
                <LinearGradient
                  colors={[achievement.color, achievement.color + "CC"] as [string, string, ...string[]]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={detailStyles.doneBtnGradient}
                >
                  <Text style={detailStyles.doneBtnText}>Nice!</Text>
                </LinearGradient>
              </Pressable>
            </Animated.View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const detailStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "center",
    alignItems: "center",
    padding: 32,
  },
  card: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 28,
    overflow: "hidden",
  },
  cardInner: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 28,
    padding: 28,
    paddingTop: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: "hidden",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    opacity: 0.8,
  },
  closeBtn: {
    position: "absolute",
    top: 14,
    right: 14,
    zIndex: 10,
  },
  categoryPill: {
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
    marginBottom: 16,
  },
  categoryText: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  medalContainer: {
    marginBottom: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  glowRing: {
    position: "absolute",
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 2,
  },
  title: {
    fontSize: 24,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    marginBottom: 8,
  },
  description: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 16,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 24,
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  dateText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  doneBtn: {
    borderRadius: 14,
    overflow: "hidden",
    width: "100%",
  },
  doneBtnGradient: {
    paddingVertical: 14,
    alignItems: "center",
    borderRadius: 14,
  },
  doneBtnText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
});

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [notificationsExpanded, setNotificationsExpanded] = useState(false);
  const [priceDropOn, setPriceDropOn] = useState(false);
  const [servicesExpanded, setServicesExpanded] = useState(false);
  const [achievementsExpanded, setAchievementsExpanded] = useState(false);
  const [achievementStatuses, setAchievementStatuses] = useState<AchievementStatus[]>([]);
  const [streakData, setStreakData] = useState<StreakData>({ current: 0, longest: 0, lastWatchDate: null });
  const [unlockedInfo, setUnlockedInfo] = useState({ unlocked: 0, total: 0 });
  const [notifEnabled, setNotifEnabled] = useState(false);
  const [selectedAchievement, setSelectedAchievement] = useState<AchievementStatus | null>(null);
  const [syncEnabled, setSyncEnabledState] = useState(false);
  const [syncCode, setSyncCodeState] = useState<string | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);
  const [linkCode, setLinkCode] = useState("");
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncExpanded, setSyncExpanded] = useState(false);
  const [genreExpanded, setGenreExpanded] = useState(false);
  const [blockedGenreIds, setBlockedGenreIds] = useState<Set<number>>(new Set());
  const [genreConfirmPending, setGenreConfirmPending] = useState<readonly number[] | null>(null);
  const [langExpanded, setLangExpanded] = useState(false);
  const [englishOnly, setEnglishOnlyState] = useState(false);
  const [prefsExpanded, setPrefsExpanded] = useState(false);
  const [preferredEras, setPreferredErasState] = useState<string[]>([]);
  const [contentTypeBias, setContentTypeBiasState] = useState<ContentTypeBias>("balanced");
  const [sharingExpanded, setSharingExpanded] = useState(false);
  const [shareWatchlist, setShareWatchlist] = useState(true);
  const [shareWatched, setShareWatched] = useState(true);
  const [shareCurrentlyWatching, setShareCurrentlyWatching] = useState(true);
  const [sharingDeviceId, setSharingDeviceId] = useState<string | null>(null);
  const [myDisplayName, setMyDisplayName] = useState<string | null>(null);
  const [editNameInput, setEditNameInput] = useState("");
  const [showEditName, setShowEditName] = useState(false);
  useFocusEffect(
    useCallback(() => {
      getSelectedServices().then((ids) => setSelectedIds(new Set(ids)));
      isPriceDropEnabled().then(setPriceDropOn);
      getEnglishOnly().then(setEnglishOnlyState);
      getAllAchievementStatuses().then(setAchievementStatuses);
      getStreak().then(setStreakData);
      getUnlockedCount().then(setUnlockedInfo);
      isSyncEnabled().then(setSyncEnabledState);
      getSyncCode().then(setSyncCodeState);
      getLastSyncTime().then(setLastSynced);
      getBlockedGenres().then((ids) => setBlockedGenreIds(new Set(ids)));
      getPreferredEras().then(setPreferredErasState);
      getContentTypeBias().then(setContentTypeBiasState);
      getDeviceId().then((id) => {
        setSharingDeviceId(id);
        const apiUrl = getApiUrl();
        fetch(new URL(`/api/friends/sharing-preferences?deviceId=${encodeURIComponent(id)}`, apiUrl).toString())
          .then((r) => r.json())
          .then((prefs) => {
            setShareWatchlist(prefs.shareWatchlist ?? true);
            setShareWatched(prefs.shareWatched ?? true);
            setShareCurrentlyWatching(prefs.shareCurrentlyWatching ?? true);
          })
          .catch(() => {});
      });
      getStoredDisplayName().then((n) => { setMyDisplayName(n); setEditNameInput(n ?? ""); });
      if (Platform.OS !== "web") {
        import("expo-notifications").then((Notifications) => {
          Notifications.getPermissionsAsync().then(({ status }) => {
            setNotifEnabled(status === "granted");
          });
        });
      }
    }, [])
  );

  const toggleService = (id: number) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      setSelectedServices(Array.from(next));
      return next;
    });
  };

  const selectAll = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    const allIds = STREAMING_SERVICES.map((s) => s.id);
    setSelectedIds(new Set(allIds));
    setSelectedServices(allIds);
  };

  const clearAll = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    setSelectedIds(new Set());
    setSelectedServices([]);
  };

  const handleGenreToggle = async (ids: readonly number[]) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const isCurrentlyBlocked = ids.some((id) => blockedGenreIds.has(id));
    if (isCurrentlyBlocked) {
      const updated = await toggleBlockedGenre(ids as number[]);
      setBlockedGenreIds(new Set(updated));
    } else {
      setGenreConfirmPending(ids);
    }
  };

  const confirmBlockGenre = async () => {
    if (!genreConfirmPending) return;
    const updated = await toggleBlockedGenre(genreConfirmPending as number[]);
    setBlockedGenreIds(new Set(updated));
    setGenreConfirmPending(null);
  };

  const handleNotifToggle = async (val: boolean) => {
    if (val) {
      const granted = await requestNotificationPermission();
      setNotifEnabled(granted);
    } else {
      setNotifEnabled(false);
    }
  };

  const saveSharingPref = async (
    key: "shareWatchlist" | "shareWatched" | "shareCurrentlyWatching",
    value: boolean
  ) => {
    if (!sharingDeviceId) return;
    const next = {
      shareWatchlist: key === "shareWatchlist" ? value : shareWatchlist,
      shareWatched: key === "shareWatched" ? value : shareWatched,
      shareCurrentlyWatching: key === "shareCurrentlyWatching" ? value : shareCurrentlyWatching,
    };
    if (key === "shareWatchlist") setShareWatchlist(value);
    if (key === "shareWatched") setShareWatched(value);
    if (key === "shareCurrentlyWatching") setShareCurrentlyWatching(value);
    const apiUrl = getApiUrl();
    fetch(new URL("/api/friends/sharing-preferences", apiUrl).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: sharingDeviceId, ...next }),
    }).catch(() => {});
  };

  const handleSaveDisplayName = async () => {
    const name = editNameInput.trim();
    if (!name) return;
    await saveDisplayName(name);
    setMyDisplayName(name);
    setShowEditName(false);
  };

  const handleEnableSync = async () => {
    setSyncLoading(true);
    setSyncMessage(null);
    try {
      const { code } = await enableSync();
      setSyncEnabledState(true);
      setSyncCodeState(code);
      setSyncMessage("Sync enabled! Share this code with your other devices.");
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      setSyncMessage("Failed to enable sync. Please try again.");
    } finally {
      setSyncLoading(false);
    }
  };

  const handleLinkDevice = async () => {
    if (!linkCode.trim()) return;
    setSyncLoading(true);
    setSyncMessage(null);
    try {
      await linkDevice(linkCode.trim());
      setSyncEnabledState(true);
      setSyncCodeState(linkCode.trim().toUpperCase());
      setShowLinkInput(false);
      setLinkCode("");
      setSyncMessage("Device linked! Your data has been synced.");
      const ts = await getLastSyncTime();
      setLastSynced(ts);
      if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      setSyncMessage(e.message || "Failed to link device.");
    } finally {
      setSyncLoading(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncLoading(true);
    setSyncMessage(null);
    try {
      await syncNow();
      const ts = await getLastSyncTime();
      setLastSynced(ts);
      setSyncMessage("Synced successfully!");
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      setSyncMessage("Sync failed. Please try again.");
    } finally {
      setSyncLoading(false);
    }
  };

  const handleDisableSync = async () => {
    setSyncLoading(true);
    try {
      await disableSync();
      setSyncEnabledState(false);
      setSyncCodeState(null);
      setLastSynced(null);
      setSyncMessage("Sync disabled.");
      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {
      setSyncMessage("Failed to disable sync.");
    } finally {
      setSyncLoading(false);
    }
  };

  const subscriptionServices = STREAMING_SERVICES.filter((s) => s.category === "subscription");
  const freeServices = STREAMING_SERVICES.filter((s) => s.category === "free");
  const liveServices = STREAMING_SERVICES.filter((s) => s.category === "live");

  const selectedCount = selectedIds.size;

  const unlockedStatuses = achievementStatuses.filter((s) => s.unlocked);
  const lockedStatuses = achievementStatuses.filter((s) => !s.unlocked);

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        <View style={{ paddingTop: insets.top + webTopInset + 8 }}>
          <View style={styles.headerRow}>
            <Text style={styles.pageTitle}>Settings</Text>
          </View>

          <View style={styles.streakSection}>
            <View style={styles.streakCard}>
              <View style={styles.streakIconWrap}>
                <Ionicons name="flame" size={28} color="#EF4444" />
              </View>
              <View style={styles.streakInfo}>
                <Text style={styles.streakNumber}>{streakData.current}</Text>
                <Text style={styles.streakLabel}>Day Streak</Text>
              </View>
              <View style={styles.streakDivider} />
              <View style={styles.streakInfo}>
                <Text style={styles.streakNumber}>{streakData.longest}</Text>
                <Text style={styles.streakLabel}>Best Streak</Text>
              </View>
              <View style={styles.streakDivider} />
              <View style={styles.streakInfo}>
                <Text style={styles.streakNumber}>{unlockedInfo.unlocked}</Text>
                <Text style={styles.streakLabel}>Badges</Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => router.push("/matchmaker" as any)}
            style={({ pressed }) => [styles.matchmakerBtn, { opacity: pressed ? 0.85 : 1 }]}
          >
            <LinearGradient
              colors={[Colors.dark.tint + "20", Colors.dark.surface] as [string, string, ...string[]]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View style={styles.matchmakerIcon}>
              <Ionicons name="people" size={22} color={Colors.dark.tint} />
            </View>
            <View style={styles.matchmakerInfo}>
              <Text style={styles.matchmakerTitle}>Movie Matchmaker</Text>
              <Text style={styles.matchmakerDesc}>Compare taste with friends</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.dark.textMuted} />
          </Pressable>

          <View style={styles.section}>
            <Pressable
              onPress={() => setAchievementsExpanded(!achievementsExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={achievementsExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Achievements</Text>
                  <Text style={styles.sectionSubtext}>
                    {unlockedInfo.unlocked} of {unlockedInfo.total} unlocked
                  </Text>
                </View>
              </View>
              <View style={styles.achievementBadgeCount}>
                <Ionicons name="trophy" size={14} color="#F59E0B" />
                <Text style={styles.achievementBadgeText}>{unlockedInfo.unlocked}</Text>
              </View>
            </Pressable>

            {achievementsExpanded && (
              <View style={styles.achievementsList}>
                {unlockedStatuses.length > 0 && (
                  <>
                    <Text style={styles.achievementGroupLabel}>Unlocked</Text>
                    {unlockedStatuses.map((s) => (
                      <AchievementCard key={s.achievement.id} status={s} onPress={() => setSelectedAchievement(s)} />
                    ))}
                  </>
                )}
                {lockedStatuses.length > 0 && (
                  <>
                    <Text style={[styles.achievementGroupLabel, { marginTop: unlockedStatuses.length > 0 ? 16 : 0 }]}>In Progress</Text>
                    {lockedStatuses.map((s) => (
                      <AchievementCard key={s.achievement.id} status={s} />
                    ))}
                  </>
                )}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setServicesExpanded(!servicesExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={servicesExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>My Streaming Services</Text>
                  <Text style={styles.sectionSubtext}>
                    {selectedCount === 0
                      ? "Select services to see what\u2019s available for you"
                      : `${selectedCount} service${selectedCount !== 1 ? "s" : ""} selected`}
                  </Text>
                </View>
              </View>
            </Pressable>

            {servicesExpanded && (
              <>
                <View style={styles.bulkActionsRow}>
                  <Pressable
                    onPress={selectAll}
                    style={({ pressed }) => [styles.bulkBtn, { opacity: pressed ? 0.7 : 1 }]}
                    hitSlop={8}
                  >
                    <Text style={styles.bulkBtnText}>All</Text>
                  </Pressable>
                  <Pressable
                    onPress={clearAll}
                    style={({ pressed }) => [styles.bulkBtn, { opacity: pressed ? 0.7 : 1 }]}
                    hitSlop={8}
                  >
                    <Text style={[styles.bulkBtnText, styles.bulkBtnClear]}>Clear</Text>
                  </Pressable>
                </View>

                <Text style={styles.categoryLabel}>Subscription</Text>
                <View style={styles.servicesGrid}>
                  {subscriptionServices.map((s) => (
                    <ServiceCard
                      key={s.id}
                      service={s}
                      selected={selectedIds.has(s.id)}
                      onToggle={() => toggleService(s.id)}
                    />
                  ))}
                </View>

                <Text style={styles.categoryLabel}>Free</Text>
                <View style={styles.servicesGrid}>
                  {freeServices.map((s) => (
                    <ServiceCard
                      key={s.id}
                      service={s}
                      selected={selectedIds.has(s.id)}
                      onToggle={() => toggleService(s.id)}
                    />
                  ))}
                </View>

                {liveServices.length > 0 && (
                  <>
                    <Text style={styles.categoryLabel}>Live TV</Text>
                    <View style={styles.servicesGrid}>
                      {liveServices.map((s) => (
                        <ServiceCard
                          key={s.id}
                          service={s}
                          selected={selectedIds.has(s.id)}
                          onToggle={() => toggleService(s.id)}
                        />
                      ))}
                    </View>
                  </>
                )}

                <Pressable
                  onPress={() => {
                    if (Platform.OS !== "web") {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                    }
                    setServicesExpanded(false);
                    router.push("/(tabs)/");
                  }}
                  style={({ pressed }) => [
                    styles.applyBtn,
                    selectedCount === 0 && styles.applyBtnDisabled,
                    { opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Ionicons name="checkmark-circle" size={20} color="#FFF" />
                  <Text style={styles.applyBtnText}>
                    {selectedCount === 0 ? "Select Services to Continue" : `Apply (${selectedCount} service${selectedCount !== 1 ? "s" : ""})`}
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setGenreExpanded(!genreExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={genreExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Genre Preferences</Text>
                  <Text style={styles.sectionSubtext}>
                    {blockedGenreIds.size === 0
                      ? "Tap genres to hide them from suggestions"
                      : `${blockedGenreIds.size === 1 ? "1 genre" : `${[...new Set(PREFERENCE_GENRES.filter(g => g.ids.some(id => blockedGenreIds.has(id))).map(g => g.label))].length} genres`} hidden from suggestions`}
                  </Text>
                </View>
              </View>
              {blockedGenreIds.size > 0 && (
                <View style={styles.achievementBadgeCount}>
                  <Ionicons name="eye-off" size={14} color="#EF4444" />
                  <Text style={[styles.achievementBadgeText, { color: "#EF4444" }]}>
                    {PREFERENCE_GENRES.filter(g => g.ids.some(id => blockedGenreIds.has(id))).length}
                  </Text>
                </View>
              )}
            </Pressable>

            {genreExpanded && (
              <View style={styles.genreGrid}>
                {PREFERENCE_GENRES.map((genre) => {
                  const isBlocked = genre.ids.some((id) => blockedGenreIds.has(id));
                  return (
                    <Pressable
                      key={genre.label}
                      onPress={() => handleGenreToggle(genre.ids)}
                      style={({ pressed }) => [
                        styles.genreChip,
                        isBlocked && styles.genreChipBlocked,
                        { opacity: pressed ? 0.7 : 1 },
                      ]}
                    >
                      {isBlocked && (
                        <Ionicons name="eye-off" size={13} color="#EF4444" />
                      )}
                      <Text style={[styles.genreChipText, isBlocked && styles.genreChipTextBlocked]}>
                        {genre.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setLangExpanded(!langExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={langExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Language</Text>
                  <Text style={styles.sectionSubtext}>
                    {englishOnly ? "English only" : "All languages"}
                  </Text>
                </View>
              </View>
            </Pressable>

            {langExpanded && (
              <View style={{ paddingTop: 12 }}>
                <View style={styles.notifRow}>
                  <View style={styles.notifInfo}>
                    <View style={styles.notifTextWrap}>
                      <Text style={styles.notifTitle}>English only</Text>
                      <Text style={styles.notifDesc}>
                        Hide foreign-language movies and TV shows from all feeds
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={englishOnly}
                    onValueChange={async (val) => {
                      setEnglishOnlyState(val);
                      await setEnglishOnly(val);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    trackColor={{ false: Colors.dark.surface, true: Colors.dark.accentGreen }}
                    thumbColor="#FFF"
                  />
                </View>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setPrefsExpanded(!prefsExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={prefsExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Preferences</Text>
                  <Text style={styles.sectionSubtext}>Taste signals & resets</Text>
                </View>
              </View>
            </Pressable>

            {prefsExpanded && (
              <View style={{ paddingTop: 4 }}>
                <Text style={styles.prefSubheading}>Content Era</Text>
                <Text style={[styles.sectionSubtext, { marginBottom: 10 }]}>
                  Which decades do you love? Picks more content from those eras.
                </Text>
                <View style={styles.genreGrid}>
                  {PREFERENCE_ERAS.map((era) => {
                    const active = preferredEras.includes(era.label);
                    return (
                      <Pressable
                        key={era.label}
                        onPress={async () => {
                          if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          const updated = await togglePreferredEra(era.label);
                          setPreferredErasState(updated);
                        }}
                        style={({ pressed }) => [
                          styles.genreChip,
                          active && styles.eraChipActive,
                          { opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        {active && <Ionicons name="checkmark" size={13} color={Colors.dark.accent} />}
                        <Text style={[styles.genreChipText, active && { color: Colors.dark.accent }]}>
                          {era.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.prefSubheading, { marginTop: 4 }]}>Content Type</Text>
                <Text style={[styles.sectionSubtext, { marginBottom: 10 }]}>
                  Do you prefer movies, TV shows, or both equally?
                </Text>
                <View style={styles.biasRow}>
                  {(["movies", "balanced", "tv"] as ContentTypeBias[]).map((opt) => {
                    const labels: Record<ContentTypeBias, string> = {
                      movies: "Movies",
                      balanced: "Balanced",
                      tv: "TV Shows",
                    };
                    const active = contentTypeBias === opt;
                    return (
                      <Pressable
                        key={opt}
                        onPress={async () => {
                          if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          await setContentTypeBias(opt);
                          setContentTypeBiasState(opt);
                        }}
                        style={({ pressed }) => [
                          styles.biasButton,
                          active && styles.biasButtonActive,
                          { opacity: pressed ? 0.7 : 1 },
                        ]}
                      >
                        <Text style={[styles.biasButtonText, active && styles.biasButtonTextActive]}>
                          {labels[opt]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.resetDivider} />

                <Text style={styles.prefSubheading}>Resets</Text>
                <Pressable
                  onPress={() => {
                    Alert.alert(
                      "Reset Recommendation Engine",
                      "This clears your likes and dislikes so the app stops suggesting content based on what you tested. Your watchlist and ratings are kept.",
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Reset",
                          style: "destructive",
                          onPress: async () => {
                            await resetRecommendationSignals();
                            if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setTimeout(() => {
                              Alert.alert("Done", "Recommendation engine has been reset. Fresh suggestions will appear shortly.");
                            }, 300);
                          },
                        },
                      ]
                    );
                  }}
                  style={({ pressed }) => [styles.resetButton, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <Ionicons name="refresh-circle-outline" size={20} color="#EF4444" />
                  <Text style={styles.resetButtonText}>Reset Recommendation Engine</Text>
                </Pressable>
                <Text style={[styles.sectionSubtext, { marginBottom: 14, marginLeft: 4 }]}>
                  Clears likes & dislikes. Keeps your watchlist and ratings.
                </Text>

                <Pressable
                  onPress={() => {
                    Alert.alert(
                      "Reset All Achievements",
                      "This will clear all unlocked achievements and your watch streak. This cannot be undone.",
                      [
                        { text: "Cancel", style: "cancel" },
                        {
                          text: "Reset",
                          style: "destructive",
                          onPress: async () => {
                            await resetAchievements();
                            const [freshStatuses, freshInfo] = await Promise.all([
                              getAllAchievementStatuses(),
                              getUnlockedCount(),
                            ]);
                            setAchievementStatuses(freshStatuses);
                            setUnlockedInfo(freshInfo);
                            if (Platform.OS !== "web") Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                            setTimeout(() => {
                              Alert.alert("Done", "All achievements have been cleared.");
                            }, 300);
                          },
                        },
                      ]
                    );
                  }}
                  style={({ pressed }) => [styles.resetButton, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <Ionicons name="trophy-outline" size={20} color="#EF4444" />
                  <Text style={styles.resetButtonText}>Reset All Achievements</Text>
                </Pressable>
                <Text style={[styles.sectionSubtext, { marginBottom: 14, marginLeft: 4 }]}>
                  Clears all badges and your watch streak. Cannot be undone.
                </Text>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setSharingExpanded(!sharingExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={sharingExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Friends Sharing</Text>
                  <Text style={styles.sectionSubtext}>Control what friends can see</Text>
                </View>
              </View>
              <Ionicons name="people-outline" size={20} color={Colors.dark.textMuted} />
            </Pressable>

            {sharingExpanded && (
              <View style={{ paddingHorizontal: 4, paddingBottom: 12 }}>
                {/* Display name */}
                <View style={styles.toggleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.toggleLabel}>Your display name</Text>
                    <Text style={styles.toggleDesc}>{myDisplayName ?? "Not set"}</Text>
                  </View>
                  <Pressable
                    onPress={() => { setEditNameInput(myDisplayName ?? ""); setShowEditName(true); }}
                    style={styles.editNameBtn}
                  >
                    <Text style={styles.editNameBtnText}>Edit</Text>
                  </Pressable>
                </View>

                {showEditName && (
                  <View style={{ marginBottom: 12 }}>
                    <TextInput
                      style={styles.nameEditInput}
                      value={editNameInput}
                      onChangeText={setEditNameInput}
                      placeholder="Your display name"
                      placeholderTextColor={Colors.dark.textMuted}
                      maxLength={40}
                      autoFocus
                      returnKeyType="done"
                      onSubmitEditing={handleSaveDisplayName}
                    />
                    <Pressable style={styles.saveNameBtn} onPress={handleSaveDisplayName}>
                      <Text style={styles.saveNameBtnText}>Save Name</Text>
                    </Pressable>
                  </View>
                )}

                <View style={styles.divider} />

                {/* Sharing toggles */}
                <View style={styles.toggleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.toggleLabel}>Share Watchlist</Text>
                    <Text style={styles.toggleDesc}>Friends can see titles you've saved</Text>
                  </View>
                  <Switch
                    value={shareWatchlist}
                    onValueChange={(v) => saveSharingPref("shareWatchlist", v)}
                    trackColor={{ false: Colors.dark.border, true: Colors.dark.tint }}
                    thumbColor="#fff"
                  />
                </View>

                <View style={styles.toggleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.toggleLabel}>Share Watched & Ratings</Text>
                    <Text style={styles.toggleDesc}>Friends see what you've watched and your ratings</Text>
                  </View>
                  <Switch
                    value={shareWatched}
                    onValueChange={(v) => saveSharingPref("shareWatched", v)}
                    trackColor={{ false: Colors.dark.border, true: Colors.dark.tint }}
                    thumbColor="#fff"
                  />
                </View>

                <View style={styles.toggleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.toggleLabel}>Share Currently Watching</Text>
                    <Text style={styles.toggleDesc}>Friends see series you're actively tracking</Text>
                  </View>
                  <Switch
                    value={shareCurrentlyWatching}
                    onValueChange={(v) => saveSharingPref("shareCurrentlyWatching", v)}
                    trackColor={{ false: Colors.dark.border, true: Colors.dark.tint }}
                    thumbColor="#fff"
                  />
                </View>
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setSyncExpanded(!syncExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={syncExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Cross-Device Sync</Text>
                  <Text style={styles.sectionSubtext}>
                    {syncEnabled ? "Connected" : "Not set up"}
                  </Text>
                </View>
              </View>
              <View style={styles.syncStatusBadge}>
                <Ionicons
                  name={syncEnabled ? "cloud-done" : "cloud-offline"}
                  size={14}
                  color={syncEnabled ? Colors.dark.accentGreen : Colors.dark.textMuted}
                />
              </View>
            </Pressable>

            {syncExpanded && (
              <View style={styles.syncContent}>
                <Text style={styles.syncDesc}>
                  Sync your watchlist, watched items, liked/disliked content, and streaming services across all your devices.
                </Text>

                {syncMessage && (
                  <View style={styles.syncMessageBox}>
                    <Text style={styles.syncMessageText}>{syncMessage}</Text>
                  </View>
                )}

                {syncEnabled && syncCode ? (
                  <View style={styles.syncActiveContainer}>
                    <View style={styles.syncCodeBox}>
                      <Text style={styles.syncCodeLabel}>Your Sync Code</Text>
                      <Text style={styles.syncCodeValue}>{syncCode}</Text>
                      <Text style={styles.syncCodeHint}>On your other device, go to Settings and tap{"\n"}"Link to Another Device" — then enter this code</Text>
                    </View>

                    {lastSynced && (
                      <Text style={styles.lastSyncedText}>
                        Last synced: {new Date(lastSynced).toLocaleString()}
                      </Text>
                    )}

                    <View style={styles.syncButtonRow}>
                      <Pressable
                        onPress={handleSyncNow}
                        disabled={syncLoading}
                        style={({ pressed }) => [styles.syncBtn, styles.syncBtnPrimary, { opacity: pressed ? 0.8 : 1 }]}
                      >
                        {syncLoading ? (
                          <ActivityIndicator size="small" color="#FFF" />
                        ) : (
                          <>
                            <Ionicons name="sync" size={16} color="#FFF" />
                            <Text style={styles.syncBtnText}>Sync Now</Text>
                          </>
                        )}
                      </Pressable>
                      <Pressable
                        onPress={handleDisableSync}
                        disabled={syncLoading}
                        style={({ pressed }) => [styles.syncBtn, styles.syncBtnDanger, { opacity: pressed ? 0.8 : 1 }]}
                      >
                        <Ionicons name="unlink" size={16} color={Colors.dark.accentRed} />
                        <Text style={[styles.syncBtnText, { color: Colors.dark.accentRed }]}>Disconnect</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.syncSetupContainer}>
                    <Pressable
                      onPress={handleEnableSync}
                      disabled={syncLoading}
                      style={({ pressed }) => [styles.syncSetupBtn, { opacity: pressed ? 0.85 : 1 }]}
                    >
                      <LinearGradient
                        colors={[Colors.dark.tint, "#7C3AED"] as [string, string, ...string[]]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={StyleSheet.absoluteFill}
                      />
                      {syncLoading ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <>
                          <Ionicons name="cloud-upload" size={20} color="#FFF" />
                          <Text style={styles.syncSetupBtnText}>Enable Sync</Text>
                        </>
                      )}
                    </Pressable>

                    <View style={styles.syncDividerRow}>
                      <View style={styles.syncDividerLine} />
                      <Text style={styles.syncDividerText}>or</Text>
                      <View style={styles.syncDividerLine} />
                    </View>

                    {showLinkInput ? (
                      <View style={styles.linkInputRow}>
                        <TextInput
                          style={styles.linkInput}
                          value={linkCode}
                          onChangeText={setLinkCode}
                          placeholder="Enter sync code"
                          placeholderTextColor={Colors.dark.textMuted}
                          autoCapitalize="characters"
                          maxLength={8}
                        />
                        <Pressable
                          onPress={handleLinkDevice}
                          disabled={syncLoading || !linkCode.trim()}
                          style={({ pressed }) => [styles.linkBtn, { opacity: (pressed || !linkCode.trim()) ? 0.6 : 1 }]}
                        >
                          {syncLoading ? (
                            <ActivityIndicator size="small" color="#FFF" />
                          ) : (
                            <Text style={styles.linkBtnText}>Link</Text>
                          )}
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => setShowLinkInput(true)}
                        style={({ pressed }) => [styles.linkDeviceBtn, { opacity: pressed ? 0.8 : 1 }]}
                      >
                        <Ionicons name="link" size={18} color={Colors.dark.tint} />
                        <Text style={styles.linkDeviceBtnText}>Link to Another Device</Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </View>
            )}
          </View>

          <View style={styles.section}>
            <Pressable
              onPress={() => setNotificationsExpanded(!notificationsExpanded)}
              style={styles.sectionHeaderRow}
            >
              <View style={styles.sectionHeaderLeft}>
                <Ionicons
                  name={notificationsExpanded ? "chevron-down" : "chevron-forward"}
                  size={18}
                  color={Colors.dark.textMuted}
                />
                <View>
                  <Text style={styles.sectionTitle}>Notifications</Text>
                  <Text style={styles.sectionSubtext}>Alerts & reminders</Text>
                </View>
              </View>
              <Ionicons name="notifications-outline" size={20} color={Colors.dark.textMuted} />
            </Pressable>

            {notificationsExpanded && (
              <View style={{ paddingTop: 12 }}>
                {Platform.OS !== "web" && (
                  <View style={[styles.notifRow, { marginBottom: 10 }]}>
                    <View style={styles.notifInfo}>
                      <View style={styles.notifTextWrap}>
                        <Text style={styles.notifTitle}>Achievement Alerts</Text>
                        <Text style={styles.notifDesc}>
                          Get notified when you unlock a new achievement
                        </Text>
                      </View>
                    </View>
                    <Switch
                      value={notifEnabled}
                      onValueChange={handleNotifToggle}
                      trackColor={{ false: Colors.dark.surface, true: Colors.dark.accentGreen }}
                      thumbColor="#FFF"
                    />
                  </View>
                )}

                <View style={styles.notifRow}>
                  <View style={styles.notifInfo}>
                    <View style={styles.notifTextWrap}>
                      <Text style={styles.notifTitle}>Stream Alerts</Text>
                      <Text style={styles.notifDesc}>
                        Get notified when a watchlisted title becomes available to stream on your services
                      </Text>
                    </View>
                  </View>
                  <Switch
                    value={priceDropOn}
                    onValueChange={(val) => {
                      setPriceDropOn(val);
                      setPriceDropEnabled(val);
                      if (Platform.OS !== "web") {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      }
                    }}
                    trackColor={{ false: Colors.dark.surface, true: Colors.dark.accentGreen }}
                    thumbColor="#FFF"
                  />
                </View>
              </View>
            )}
          </View>
        </View>

        <Pressable
          onPress={() => {
            if (Platform.OS !== "web") {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            }
            if (Platform.OS === "ios") {
              Linking.openURL("itms-apps://itunes.apple.com/us/app/id6759346051");
            } else if (Platform.OS === "android") {
              Linking.openURL("https://play.google.com/store/apps/details?id=com.streamwise.app");
            } else {
              Linking.openURL("https://streamwise.live");
            }
          }}
          style={({ pressed }) => [styles.updateBtn, { opacity: pressed ? 0.7 : 1 }]}
        >
          <Ionicons name="cloud-download-outline" size={18} color={Colors.dark.tint} />
          <Text style={styles.updateBtnText}>Check for Updates</Text>
        </Pressable>

        <Text style={styles.versionText}>StreamWise v{Constants.expoConfig?.version ?? "—"}</Text>
      </ScrollView>

      <AchievementDetailModal
        status={selectedAchievement}
        visible={!!selectedAchievement}
        onClose={() => setSelectedAchievement(null)}
      />

      {/* Genre block confirmation */}
      <Modal
        visible={genreConfirmPending !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setGenreConfirmPending(null)}
      >
        <Pressable
          style={styles.genreConfirmOverlay}
          onPress={() => setGenreConfirmPending(null)}
        >
          <Pressable style={styles.genreConfirmCard} onPress={() => {}}>
            <Ionicons name="eye-off-outline" size={28} color="#EF4444" style={{ marginBottom: 12 }} />
            <Text style={styles.genreConfirmTitle}>Hide Genre?</Text>
            <Text style={styles.genreConfirmBody}>
              You will no longer see suggestions including this Genre.{"\n"}Remember my Choice?
            </Text>
            <View style={styles.genreConfirmButtons}>
              <Pressable
                style={[styles.genreConfirmBtn, styles.genreConfirmBtnNo]}
                onPress={() => setGenreConfirmPending(null)}
              >
                <Text style={styles.genreConfirmBtnNoText}>No</Text>
              </Pressable>
              <Pressable
                style={[styles.genreConfirmBtn, styles.genreConfirmBtnYes]}
                onPress={confirmBlockGenre}
              >
                <Text style={styles.genreConfirmBtnYesText}>Yes</Text>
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
  headerRow: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  pageTitle: {
    color: Colors.dark.text,
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  streakSection: {
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  streakCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  streakIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(239, 68, 68, 0.15)",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  streakInfo: {
    flex: 1,
    alignItems: "center",
  },
  streakNumber: {
    color: Colors.dark.text,
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    lineHeight: 26,
  },
  streakLabel: {
    color: Colors.dark.textMuted,
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    marginTop: 2,
  },
  streakDivider: {
    width: 1,
    height: 28,
    backgroundColor: Colors.dark.border,
    marginHorizontal: 4,
  },
  section: {
    paddingHorizontal: 16,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flex: 1,
  },
  sectionTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 2,
  },
  sectionSubtext: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  achievementBadgeCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.dark.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  achievementBadgeText: {
    color: "#F59E0B",
    fontSize: 14,
    fontFamily: "Inter_700Bold",
  },
  achievementsList: {
    marginBottom: 20,
  },
  achievementGroupLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  achievementCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surface,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    gap: 10,
  },
  achievementCardLocked: {
    opacity: 0.7,
  },
  achievementInfo: {
    flex: 1,
  },
  achievementTitle: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  achievementTitleLocked: {
    color: Colors.dark.textSecondary,
  },
  achievementDesc: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  progressBarWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  progressBarBg: {
    flex: 1,
    height: 4,
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressBarFill: {
    height: 4,
    borderRadius: 2,
  },
  progressText: {
    color: Colors.dark.textMuted,
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    minWidth: 30,
  },
  bulkActions: {
    flexDirection: "row",
    gap: 8,
  },
  bulkActionsRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
  },
  bulkBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  bulkBtnText: {
    color: Colors.dark.tint,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  bulkBtnClear: {
    color: Colors.dark.textMuted,
  },
  categoryLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 6,
  },
  servicesGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
  },
  serviceCard: {
    width: 90,
    alignItems: "center",
    padding: 10,
    borderRadius: 14,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1.5,
    borderColor: Colors.dark.border,
    position: "relative",
  },
  serviceCardSelected: {
    borderColor: Colors.dark.tint,
    backgroundColor: "rgba(99, 102, 241, 0.1)",
  },
  serviceLogo: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  serviceName: {
    color: Colors.dark.text,
    fontSize: 11,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    marginTop: 6,
    lineHeight: 14,
  },
  checkBadge: {
    position: "absolute",
    top: 4,
    right: 4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.dark.tint,
    justifyContent: "center",
    alignItems: "center",
  },
  applyBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: Colors.dark.tint,
    marginTop: 8,
  },
  applyBtnDisabled: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  applyBtnText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  notifRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  notifInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
    marginRight: 12,
  },
  notifTextWrap: {
    flex: 1,
  },
  notifTitle: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  notifDesc: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
    lineHeight: 16,
  },
  matchmakerBtn: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.tint + "30",
    overflow: "hidden",
    gap: 12,
  },
  matchmakerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.dark.tint + "15",
    justifyContent: "center",
    alignItems: "center",
  },
  matchmakerInfo: {
    flex: 1,
  },
  matchmakerTitle: {
    color: Colors.dark.text,
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  matchmakerDesc: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  updateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    alignSelf: "center",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginTop: 24,
  },
  updateBtnText: {
    color: Colors.dark.tint,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  versionText: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingVertical: 24,
    opacity: 0.6,
  },
  syncStatusBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.dark.surface,
    alignItems: "center" as const,
    justifyContent: "center" as const,
  },
  syncContent: {
    marginTop: 12,
  },
  syncDesc: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 16,
    lineHeight: 18,
  },
  syncMessageBox: {
    backgroundColor: Colors.dark.tint + "15",
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: Colors.dark.tint + "30",
  },
  syncMessageText: {
    color: Colors.dark.tint,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
  },
  syncActiveContainer: {
    gap: 12,
  },
  syncCodeBox: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 14,
    padding: 20,
    alignItems: "center" as const,
    borderWidth: 1,
    borderColor: Colors.dark.tint + "20",
  },
  syncCodeLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    marginBottom: 8,
    textTransform: "uppercase" as const,
    letterSpacing: 1,
  },
  syncCodeValue: {
    color: Colors.dark.tint,
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    letterSpacing: 4,
  },
  syncCodeHint: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 10,
  },
  lastSyncedText: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    textAlign: "center" as const,
  },
  syncButtonRow: {
    flexDirection: "row" as const,
    gap: 10,
  },
  syncBtn: {
    flex: 1,
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 6,
  },
  syncBtnPrimary: {
    backgroundColor: Colors.dark.tint,
  },
  syncBtnDanger: {
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.accentRed + "40",
  },
  syncBtnText: {
    color: "#FFF",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  syncSetupContainer: {
    gap: 14,
  },
  syncSetupBtn: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
    overflow: "hidden" as const,
  },
  syncSetupBtnText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
  },
  syncDividerRow: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: 12,
  },
  syncDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  syncDividerText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  linkInputRow: {
    flexDirection: "row" as const,
    gap: 10,
  },
  linkInput: {
    flex: 1,
    backgroundColor: Colors.dark.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: Colors.dark.text,
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 2,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    textAlign: "center" as const,
  },
  linkBtn: {
    backgroundColor: Colors.dark.tint,
    borderRadius: 12,
    paddingHorizontal: 20,
    justifyContent: "center" as const,
    alignItems: "center" as const,
  },
  linkBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  linkDeviceBtn: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.tint + "30",
  },
  linkDeviceBtnText: {
    color: Colors.dark.tint,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  settingsSection: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: Colors.dark.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: "hidden" as const,
  },
  sectionHeader: {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  badge: {
    backgroundColor: Colors.dark.tint,
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    marginLeft: 4,
  },
  badgeText: {
    color: "#FFF",
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
  emptyText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    lineHeight: 18,
  },
  genreGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
  },
  genreChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  genreChipBlocked: {
    backgroundColor: "rgba(239, 68, 68, 0.12)",
    borderColor: "rgba(239, 68, 68, 0.4)",
  },
  genreChipText: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
  },
  genreChipTextBlocked: {
    color: "#EF4444",
  },
  eraChipActive: {
    backgroundColor: Colors.dark.accent + "20",
    borderColor: Colors.dark.accent + "60",
  },
  prefSubheading: {
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: 12,
  },
  biasRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  biasButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  biasButtonActive: {
    backgroundColor: Colors.dark.accent + "20",
    borderColor: Colors.dark.accent + "60",
  },
  biasButtonText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  biasButtonTextActive: {
    color: Colors.dark.accent,
    fontFamily: "Inter_600SemiBold",
  },
  resetDivider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginVertical: 16,
  },
  resetButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 13,
    paddingHorizontal: 16,
    backgroundColor: "rgba(239,68,68,0.07)",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.2)",
    marginBottom: 6,
  },
  resetButtonText: {
    color: "#EF4444",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  toggleLabel: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 2,
  },
  toggleDesc: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 17,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.dark.border,
    marginVertical: 8,
  },
  editNameBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: Colors.dark.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  editNameBtnText: {
    color: Colors.dark.tint,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  nameEditInput: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: Colors.dark.text,
    fontSize: 15,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: 8,
  },
  saveNameBtn: {
    backgroundColor: Colors.dark.tint,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  saveNameBtnText: {
    color: "#fff",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  genreConfirmOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  genreConfirmCard: {
    backgroundColor: "#1C1C2E",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    width: "100%",
    borderWidth: 1,
    borderColor: "#2A2A3E",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 12,
  },
  genreConfirmTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 10,
    textAlign: "center",
  },
  genreConfirmBody: {
    color: "#8E8E9E",
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 21,
    textAlign: "center",
    marginBottom: 24,
  },
  genreConfirmButtons: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  genreConfirmBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: "center",
  },
  genreConfirmBtnNo: {
    backgroundColor: "#2A2A3E",
  },
  genreConfirmBtnNoText: {
    color: "#8E8E9E",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  genreConfirmBtnYes: {
    backgroundColor: "#EF4444",
  },
  genreConfirmBtnYesText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
