import { useState, useEffect, useRef, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  Platform,
  TextInput,
  Share,
  Animated,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { setStringAsync } from "@/lib/clipboard-helper";
import Colors from "@/constants/colors";
import { getApiUrl } from "@/lib/query-client";
import { getDeviceId, getDisplayName, setDisplayName } from "@/lib/device-identity";
import { getWatchedList } from "@/lib/watched";
import { saveFriend } from "@/lib/friends";

type ScreenState = "setup" | "loading" | "results";

interface CompareResult {
  friendName: string;
  matchPercent: number;
  sharedCount: number;
  myTotal: number;
  friendTotal: number;
  agreements: SharedItem[];
  disagreements: SharedItem[];
  recommendations: RecItem[];
}

interface SharedItem {
  id: number;
  title: string;
  poster: string | null;
  mediaType: string;
  myRating: number;
  friendRating: number;
  diff: number;
}

interface RecItem {
  id: number;
  title: string;
  poster: string | null;
  mediaType: string;
  rating: number;
}

function getPosterUrl(path: string | null) {
  if (!path) return undefined;
  return `https://image.tmdb.org/t/p/w185${path}`;
}

function getMatchEmoji(percent: number) {
  if (percent >= 85) return "🎯";
  if (percent >= 70) return "🔥";
  if (percent >= 50) return "👍";
  if (percent >= 30) return "🤔";
  return "😬";
}

function getMatchLabel(percent: number) {
  if (percent >= 85) return "Taste Twins!";
  if (percent >= 70) return "Great Match";
  if (percent >= 50) return "Pretty Similar";
  if (percent >= 30) return "Some Overlap";
  return "Opposites Attract";
}

export default function MatchmakerScreen() {
  const insets = useSafeAreaInsets();
  const webTopInset = Platform.OS === "web" ? 67 : 0;
  const params = useLocalSearchParams<{ code?: string }>();
  const [screen, setScreen] = useState<ScreenState>("setup");
  const [myCode, setMyCode] = useState<string | null>(null);
  const [friendCode, setFriendCode] = useState(params.code || "");
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [profileReady, setProfileReady] = useState(false);
  const [ratingCount, setRatingCount] = useState(0);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [comparedFriendCode, setComparedFriendCode] = useState<string | null>(null);

  const percentAnim = useRef(new Animated.Value(0)).current;
  const cardAnims = useRef(
    Array.from({ length: 10 }, () => new Animated.Value(0))
  ).current;

  useEffect(() => {
    if (params.code) {
      setFriendCode(params.code);
    }
  }, [params.code]);

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    const deviceId = await getDeviceId();
    const name = await getDisplayName();
    if (name) setDisplayNameInput(name);
    const watched = await getWatchedList();
    setRatingCount(watched.length);

    try {
      const res = await fetch(
        new URL(`/api/matchmaker/profile/${deviceId}`, getApiUrl()).toString()
      );
      const data = await res.json();
      if (data.profile) {
        setMyCode(data.profile.code);
        setProfileReady(true);
      }
    } catch {}
  };

  const syncProfile = async () => {
    setSyncing(true);
    setError(null);
    try {
      const deviceId = await getDeviceId();
      const watched = await getWatchedList();
      if (watched.length < 3) {
        setError("Rate at least 3 movies or shows to create your profile");
        setSyncing(false);
        return;
      }

      const name = displayNameInput.trim() || "Anonymous";
      await setDisplayName(name);

      const ratings = watched.map((w) => ({
        id: w.item.id,
        title: w.item.title || w.item.name || "Unknown",
        rating: w.rating,
        mediaType: w.mediaType,
        poster: w.item.poster_path,
      }));

      const res = await fetch(
        new URL("/api/matchmaker/profile", getApiUrl()).toString(),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId, displayName: name, ratings }),
        }
      );
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setMyCode(data.code);
        setProfileReady(true);
        setRatingCount(ratings.length);
        if (Platform.OS !== "web") {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
      }
    } catch {
      setError("Failed to sync profile. Check your connection.");
    }
    setSyncing(false);
  };

  const compareTaste = async () => {
    const code = friendCode.trim().toUpperCase();
    if (code.length < 4) {
      setError("Enter a valid friend code");
      return;
    }
    setScreen("loading");
    setError(null);
    try {
      const deviceId = await getDeviceId();
      const res = await fetch(
        new URL(`/api/matchmaker/compare/${code}`, getApiUrl()).toString(),
        { headers: { "x-device-id": deviceId } }
      );
      const data = await res.json();
      if (data.error) {
        setError(data.error);
        setScreen("setup");
        return;
      }
      setResult(data);
      setComparedFriendCode(code);
      setScreen("results");
      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      animateResults(data.matchPercent);

      await saveFriend({
        code,
        displayName: data.friendName,
        matchPercent: data.matchPercent,
        lastCompared: new Date().toISOString(),
        recommendations: (data.recommendations || []).slice(0, 6),
      });
    } catch {
      setError("Failed to compare. Check the code and try again.");
      setScreen("setup");
    }
  };

  const animateResults = (percent: number) => {
    percentAnim.setValue(0);
    cardAnims.forEach((a) => a.setValue(0));

    Animated.timing(percentAnim, {
      toValue: percent,
      duration: 1200,
      useNativeDriver: false,
    }).start();

    cardAnims.forEach((anim, i) => {
      Animated.timing(anim, {
        toValue: 1,
        duration: 400,
        delay: 400 + i * 80,
        useNativeDriver: true,
      }).start();
    });
  };

  const shareCode = async () => {
    if (!myCode) return;
    const deepLink = `streamwise://matchmaker?code=${myCode}`;
    const message = `Compare our movie taste on StreamWise! My code: ${myCode}\n\nOpen directly: ${deepLink}`;
    if (Platform.OS === "web") {
      await setStringAsync(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      try {
        await Share.share({ message });
      } catch {}
    }
  };

  const copyCode = async () => {
    if (!myCode) return;
    if (Platform.OS === "web") {
      await setStringAsync(myCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      try {
        await Share.share({ message: myCode });
      } catch {}
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const renderSetup = () => (
    <View style={s.setupContainer}>
      {!profileReady ? (
        <View style={s.section}>
          <LinearGradient
            colors={["#6366F120", "transparent"] as [string, string, ...string[]]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={s.heroGradient}
          />
          <View style={s.heroIcon}>
            <Ionicons name="people" size={48} color={Colors.dark.tint} />
          </View>
          <Text style={s.heroTitle}>Movie Matchmaker</Text>
          <Text style={s.heroSubtitle}>
            Compare your taste in movies and shows with friends. See what you agree on, where you differ, and discover new recommendations.
          </Text>

          <View style={s.setupCard}>
            <Text style={s.stepLabel}>Your display name</Text>
            <TextInput
              style={s.nameInput}
              value={displayNameInput}
              onChangeText={setDisplayNameInput}
              placeholder="Enter your name"
              placeholderTextColor={Colors.dark.textMuted}
              maxLength={30}
            />

            <View style={s.ratingInfo}>
              <Ionicons name="film-outline" size={16} color={Colors.dark.textMuted} />
              <Text style={s.ratingInfoText}>
                {ratingCount} rated item{ratingCount !== 1 ? "s" : ""} will be shared
              </Text>
            </View>

            {ratingCount < 3 && (
              <View style={s.warningRow}>
                <Ionicons name="warning" size={16} color="#F59E0B" />
                <Text style={s.warningText}>
                  Rate at least 3 items to create your profile
                </Text>
              </View>
            )}

            <Pressable
              onPress={syncProfile}
              disabled={syncing || ratingCount < 3}
              style={({ pressed }) => [
                s.primaryBtn,
                (syncing || ratingCount < 3) && s.primaryBtnDisabled,
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              {syncing ? (
                <ActivityIndicator color="#FFF" size="small" />
              ) : (
                <>
                  <Ionicons name="sparkles" size={18} color="#FFF" />
                  <Text style={s.primaryBtnText}>Create My Profile</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={s.section}>
          <View style={s.codeSection}>
            <Text style={s.codeSectionTitle}>Your Taste Code</Text>
            <Text style={s.codeSectionSubtitle}>Share this code with friends</Text>

            <View style={s.codeDisplay}>
              {myCode?.split("").map((char, i) => (
                <View key={i} style={s.codeLetter}>
                  <Text style={s.codeLetterText}>{char}</Text>
                </View>
              ))}
            </View>

            <View style={s.codeActions}>
              <Pressable
                onPress={copyCode}
                style={({ pressed }) => [s.codeActionBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name={copied ? "checkmark" : "copy-outline"} size={18} color={Colors.dark.tint} />
                <Text style={s.codeActionText}>{copied ? "Copied!" : "Copy"}</Text>
              </Pressable>
              <Pressable
                onPress={shareCode}
                style={({ pressed }) => [s.codeActionBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="share-outline" size={18} color={Colors.dark.tint} />
                <Text style={s.codeActionText}>Share</Text>
              </Pressable>
              <Pressable
                onPress={syncProfile}
                style={({ pressed }) => [s.codeActionBtn, { opacity: pressed ? 0.7 : 1 }]}
              >
                <Ionicons name="refresh-outline" size={18} color={Colors.dark.tint} />
                <Text style={s.codeActionText}>Update</Text>
              </Pressable>
            </View>
          </View>

          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>or enter a friend's code</Text>
            <View style={s.dividerLine} />
          </View>

          <View style={s.compareSection}>
            <TextInput
              style={s.codeInput}
              value={friendCode}
              onChangeText={(t) => setFriendCode(t.toUpperCase())}
              placeholder="Enter friend's code"
              placeholderTextColor={Colors.dark.textMuted}
              maxLength={6}
              autoCapitalize="characters"
              autoCorrect={false}
            />
            <Pressable
              onPress={compareTaste}
              disabled={friendCode.trim().length < 4}
              style={({ pressed }) => [
                s.compareBtn,
                friendCode.trim().length < 4 && s.compareBtnDisabled,
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Ionicons name="search" size={18} color="#FFF" />
              <Text style={s.compareBtnText}>Compare</Text>
            </Pressable>
          </View>
        </View>
      )}

      {error && (
        <View style={s.errorRow}>
          <Ionicons name="alert-circle" size={16} color={Colors.dark.accentRed} />
          <Text style={s.errorText}>{error}</Text>
        </View>
      )}
    </View>
  );

  const renderLoading = () => (
    <View style={s.loadingContainer}>
      <ActivityIndicator size="large" color={Colors.dark.tint} />
      <Text style={s.loadingText}>Comparing your taste...</Text>
    </View>
  );

  const renderResults = () => {
    if (!result) return null;

    const displayPercent = percentAnim.interpolate({
      inputRange: [0, 100],
      outputRange: ["0", String(result.matchPercent)],
    });

    return (
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={s.resultsHeader}>
          <LinearGradient
            colors={[Colors.dark.tint + "25", "transparent"] as [string, string, ...string[]]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={[StyleSheet.absoluteFill, { borderRadius: 24 }]}
          />
          <Text style={s.matchEmoji}>{getMatchEmoji(result.matchPercent)}</Text>

          <View style={s.percentRow}>
            <Animated.Text style={s.percentNumber}>
              {percentAnim.interpolate({
                inputRange: [0, 100],
                outputRange: ["0%", `${result.matchPercent}%`],
              })}
            </Animated.Text>
          </View>

          <Text style={s.matchLabel}>{getMatchLabel(result.matchPercent)}</Text>
          <Text style={s.matchSubtitle}>
            You and {result.friendName} share {result.sharedCount} rated title{result.sharedCount !== 1 ? "s" : ""}
          </Text>

          <View style={s.statsRow}>
            <View style={s.statBox}>
              <Text style={s.statNumber}>{result.myTotal}</Text>
              <Text style={s.statLabel}>Your ratings</Text>
            </View>
            <View style={[s.statBox, s.statBoxMiddle]}>
              <Text style={s.statNumber}>{result.sharedCount}</Text>
              <Text style={s.statLabel}>In common</Text>
            </View>
            <View style={s.statBox}>
              <Text style={s.statNumber}>{result.friendTotal}</Text>
              <Text style={s.statLabel}>{result.friendName}'s</Text>
            </View>
          </View>
        </View>

        {result.agreements.length > 0 && (
          <Animated.View style={[s.resultSection, { opacity: cardAnims[0], transform: [{ translateY: cardAnims[0].interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
            <View style={s.resultSectionHeader}>
              <Ionicons name="heart" size={18} color="#10B981" />
              <Text style={s.resultSectionTitle}>Where You Agree</Text>
            </View>
            {result.agreements.map((item, i) => (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/detail/${item.mediaType}/${item.id}` as any)}
                style={({ pressed }) => [s.compareItem, { opacity: pressed ? 0.8 : 1 }]}
              >
                {item.poster ? (
                  <Image source={{ uri: getPosterUrl(item.poster) }} style={s.comparePoster} contentFit="cover" transition={200} />
                ) : (
                  <View style={[s.comparePoster, s.comparePosterPlaceholder]}>
                    <Ionicons name="film" size={16} color={Colors.dark.textMuted} />
                  </View>
                )}
                <View style={s.compareInfo}>
                  <Text style={s.compareTitle} numberOfLines={1}>{item.title}</Text>
                  <View style={s.ratingCompare}>
                    <Text style={s.ratingYou}>You: {item.myRating}/10</Text>
                    <Text style={s.ratingFriend}>{result.friendName}: {item.friendRating}/10</Text>
                  </View>
                </View>
                <View style={[s.diffBadge, s.diffBadgeGood]}>
                  <Text style={s.diffBadgeText}>±{item.diff}</Text>
                </View>
              </Pressable>
            ))}
          </Animated.View>
        )}

        {result.disagreements.length > 0 && result.disagreements[0].diff > 2 && (
          <Animated.View style={[s.resultSection, { opacity: cardAnims[1], transform: [{ translateY: cardAnims[1].interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
            <View style={s.resultSectionHeader}>
              <Ionicons name="flash" size={18} color="#F59E0B" />
              <Text style={s.resultSectionTitle}>Biggest Disagreements</Text>
            </View>
            {result.disagreements.filter((d) => d.diff > 2).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/detail/${item.mediaType}/${item.id}` as any)}
                style={({ pressed }) => [s.compareItem, { opacity: pressed ? 0.8 : 1 }]}
              >
                {item.poster ? (
                  <Image source={{ uri: getPosterUrl(item.poster) }} style={s.comparePoster} contentFit="cover" transition={200} />
                ) : (
                  <View style={[s.comparePoster, s.comparePosterPlaceholder]}>
                    <Ionicons name="film" size={16} color={Colors.dark.textMuted} />
                  </View>
                )}
                <View style={s.compareInfo}>
                  <Text style={s.compareTitle} numberOfLines={1}>{item.title}</Text>
                  <View style={s.ratingCompare}>
                    <Text style={s.ratingYou}>You: {item.myRating}/10</Text>
                    <Text style={s.ratingFriend}>{result.friendName}: {item.friendRating}/10</Text>
                  </View>
                </View>
                <View style={[s.diffBadge, s.diffBadgeBad]}>
                  <Text style={s.diffBadgeText}>±{item.diff}</Text>
                </View>
              </Pressable>
            ))}
          </Animated.View>
        )}

        {result.recommendations.length > 0 && (
          <Animated.View style={[s.resultSection, { opacity: cardAnims[2], transform: [{ translateY: cardAnims[2].interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }] }]}>
            <View style={s.resultSectionHeader}>
              <Ionicons name="bulb" size={18} color="#8B5CF6" />
              <Text style={s.resultSectionTitle}>{result.friendName} Recommends</Text>
            </View>
            <Text style={s.recSubtitle}>
              Highly rated by {result.friendName} but not yet on your radar
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.recRow}>
              {result.recommendations.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/detail/${item.mediaType}/${item.id}` as any)}
                  style={({ pressed }) => [s.recCard, { opacity: pressed ? 0.8 : 1 }]}
                >
                  {item.poster ? (
                    <Image source={{ uri: getPosterUrl(item.poster) }} style={s.recPoster} contentFit="cover" transition={200} />
                  ) : (
                    <View style={[s.recPoster, s.comparePosterPlaceholder]}>
                      <Ionicons name="film" size={20} color={Colors.dark.textMuted} />
                    </View>
                  )}
                  <Text style={s.recTitle} numberOfLines={2}>{item.title}</Text>
                  <View style={s.recRating}>
                    <Ionicons name="star" size={12} color="#F59E0B" />
                    <Text style={s.recRatingText}>{item.rating}/10</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        )}

        <Pressable
          onPress={() => {
            setScreen("setup");
            setResult(null);
            setFriendCode("");
          }}
          style={({ pressed }) => [s.tryAnotherBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="arrow-back" size={18} color={Colors.dark.tint} />
          <Text style={s.tryAnotherText}>Compare with someone else</Text>
        </Pressable>
      </ScrollView>
    );
  };

  return (
    <View style={s.container}>
      <View style={[s.header, { paddingTop: insets.top + webTopInset + 8 }]}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/")} hitSlop={12} style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="arrow-back" size={24} color={Colors.dark.text} />
        </Pressable>
        <Text style={s.headerTitle}>Movie Matchmaker</Text>
        <View style={{ width: 24 }} />
      </View>

      {screen === "setup" && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 120 }}>
          {renderSetup()}
        </ScrollView>
      )}
      {screen === "loading" && renderLoading()}
      {screen === "results" && renderResults()}
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.dark.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  headerTitle: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  setupContainer: {
    padding: 16,
  },
  section: {
    gap: 0,
  },
  heroGradient: {
    position: "absolute",
    top: -16,
    left: -16,
    right: -16,
    height: 200,
    borderRadius: 24,
  },
  heroIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.dark.tint + "15",
    justifyContent: "center",
    alignItems: "center",
    alignSelf: "center",
    marginBottom: 16,
    marginTop: 8,
  },
  heroTitle: {
    color: Colors.dark.text,
    fontSize: 26,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    marginBottom: 8,
  },
  heroSubtitle: {
    color: Colors.dark.textSecondary,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
    paddingHorizontal: 8,
  },
  setupCard: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  stepLabel: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  nameInput: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    padding: 14,
    color: Colors.dark.text,
    fontSize: 16,
    fontFamily: "Inter_500Medium",
    borderWidth: 1,
    borderColor: Colors.dark.border,
    marginBottom: 12,
  },
  ratingInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  ratingInfoText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  warningRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#F59E0B15",
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  warningText: {
    color: "#F59E0B",
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  primaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: Colors.dark.tint,
    paddingVertical: 16,
    borderRadius: 14,
    marginTop: 4,
  },
  primaryBtnDisabled: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  primaryBtnText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
  codeSection: {
    alignItems: "center",
    marginBottom: 24,
  },
  codeSectionTitle: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
  },
  codeSectionSubtitle: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginBottom: 20,
  },
  codeDisplay: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  codeLetter: {
    width: 46,
    height: 56,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
    borderWidth: 2,
    borderColor: Colors.dark.tint + "50",
    justifyContent: "center",
    alignItems: "center",
  },
  codeLetterText: {
    color: Colors.dark.tint,
    fontSize: 24,
    fontFamily: "Inter_700Bold",
  },
  codeActions: {
    flexDirection: "row",
    gap: 12,
  },
  codeActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  codeActionText: {
    color: Colors.dark.tint,
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.dark.border,
  },
  dividerText: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  compareSection: {
    flexDirection: "row",
    gap: 10,
  },
  codeInput: {
    flex: 1,
    backgroundColor: Colors.dark.surface,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    letterSpacing: 3,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    textAlign: "center",
  },
  compareBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.dark.tint,
    paddingHorizontal: 20,
    borderRadius: 14,
    justifyContent: "center",
  },
  compareBtnDisabled: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  compareBtnText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.dark.accentRed + "15",
    padding: 14,
    borderRadius: 12,
    marginTop: 16,
  },
  errorText: {
    color: Colors.dark.accentRed,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: {
    color: Colors.dark.textSecondary,
    fontSize: 16,
    fontFamily: "Inter_500Medium",
  },
  resultsHeader: {
    margin: 16,
    padding: 24,
    borderRadius: 24,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    alignItems: "center",
    overflow: "hidden",
  },
  matchEmoji: {
    fontSize: 48,
    marginBottom: 8,
  },
  percentRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  percentNumber: {
    color: Colors.dark.text,
    fontSize: 56,
    fontFamily: "Inter_700Bold",
    letterSpacing: -2,
  },
  matchLabel: {
    color: Colors.dark.tint,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginTop: 4,
    marginBottom: 4,
  },
  matchSubtitle: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginBottom: 16,
  },
  statsRow: {
    flexDirection: "row",
    width: "100%",
  },
  statBox: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
  },
  statBoxMiddle: {
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: Colors.dark.border,
  },
  statNumber: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
  },
  statLabel: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 2,
  },
  resultSection: {
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  resultSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  resultSectionTitle: {
    color: Colors.dark.text,
    fontSize: 17,
    fontFamily: "Inter_700Bold",
  },
  compareItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.dark.border + "40",
  },
  comparePoster: {
    width: 40,
    height: 60,
    borderRadius: 8,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  comparePosterPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
  },
  compareInfo: {
    flex: 1,
  },
  compareTitle: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    marginBottom: 4,
  },
  ratingCompare: {
    flexDirection: "row",
    gap: 12,
  },
  ratingYou: {
    color: Colors.dark.tint,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  ratingFriend: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  diffBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  diffBadgeGood: {
    backgroundColor: "#10B98120",
  },
  diffBadgeBad: {
    backgroundColor: "#EF444420",
  },
  diffBadgeText: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_700Bold",
  },
  recSubtitle: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
  },
  recRow: {
    gap: 12,
    paddingRight: 8,
  },
  recCard: {
    width: 110,
    gap: 6,
  },
  recPoster: {
    width: 110,
    height: 160,
    borderRadius: 12,
    backgroundColor: Colors.dark.surfaceElevated,
  },
  recTitle: {
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 17,
  },
  recRating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  recRatingText: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
  },
  tryAnotherBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginHorizontal: 16,
    marginTop: 8,
    paddingVertical: 16,
    borderRadius: 14,
    backgroundColor: Colors.dark.surface,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  tryAnotherText: {
    color: Colors.dark.tint,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
});
