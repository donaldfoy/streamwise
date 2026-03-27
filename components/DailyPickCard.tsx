import { useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  useWindowDimensions,
} from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export type DailyPickItem = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  posterPath: string;
  backdropPath: string;
  voteAverage: number;
  releaseDate: string;
  overview: string;
  explanation: string;
  droppingToday?: boolean;
};

interface DailyPickCardProps {
  item: DailyPickItem;
  onPress: () => void;
}

export function DailyPickCard({ item, onPress }: DailyPickCardProps) {
  const { width } = useWindowDimensions();
  const scale = useSharedValue(1);
  const fadeIn = useSharedValue(0);

  useEffect(() => {
    fadeIn.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [item.id]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: fadeIn.value,
    transform: [{ scale: scale.value }],
  }));

  const year = item.releaseDate ? item.releaseDate.slice(0, 4) : "";
  const rating = item.voteAverage;

  const backdropUri = item.backdropPath
    ? `https://image.tmdb.org/t/p/w1280${item.backdropPath}`
    : item.posterPath
    ? `https://image.tmdb.org/t/p/w780${item.posterPath}`
    : null;

  const cardWidth = Math.min(width - 32, 600);

  return (
    <View style={[styles.wrapper, { marginHorizontal: 16 }]}>
      <View style={styles.badgeRow}>
        {item.droppingToday ? (
          <View style={[styles.badge, styles.badgeDropping]}>
            <Ionicons name="film-outline" size={12} color="#FFF" />
            <Text style={styles.badgeText}>OUT TODAY</Text>
          </View>
        ) : (
          <View style={styles.badge}>
            <Ionicons name="sunny" size={12} color="#FFF" />
            <Text style={styles.badgeText}>TODAY'S PICK</Text>
          </View>
        )}
        {item.droppingToday ? (
          <Text style={[styles.refreshNote, { color: Colors.dark.accentGreen }]}>On your watchlist</Text>
        ) : (
          <Text style={styles.refreshNote}>Refreshes tomorrow</Text>
        )}
      </View>

      <AnimatedPressable
        onPress={onPress}
        onPressIn={() => { scale.value = withSpring(0.97, { damping: 15, stiffness: 300 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 12, stiffness: 200 }); }}
        style={[styles.card, { width: cardWidth }, animStyle]}
      >
        {backdropUri ? (
          <Image
            source={{ uri: backdropUri }}
            style={styles.backdrop}
            contentFit="cover"
            transition={400}
          />
        ) : (
          <View style={[styles.backdrop, { backgroundColor: Colors.dark.surfaceElevated }]} />
        )}

        <LinearGradient
          colors={["transparent", "rgba(8,8,14,0.55)", "rgba(8,8,14,0.97)"]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />

        <View style={styles.content}>
          <Text style={styles.title} numberOfLines={2}>{item.title}</Text>

          <View style={styles.metaRow}>
            {year ? <Text style={styles.metaText}>{year}</Text> : null}
            {rating > 0 && (
              <View style={styles.ratingPill}>
                <Ionicons name="star" size={11} color={Colors.dark.accent} />
                <Text style={[styles.metaText, { color: Colors.dark.accent }]}>
                  {rating.toFixed(1)}
                </Text>
              </View>
            )}
            <View style={styles.typePill}>
              <Text style={styles.typePillText}>
                {item.mediaType === "tv" ? "TV" : "Film"}
              </Text>
            </View>
          </View>

          {item.explanation ? (
            <View style={styles.explanationRow}>
              <Ionicons name="sparkles" size={12} color={Colors.dark.tintLight} />
              <Text style={styles.explanation} numberOfLines={1}>{item.explanation}</Text>
            </View>
          ) : null}

          <View style={styles.ctaRow}>
            <View style={styles.ctaButton}>
              <Ionicons name="play" size={14} color="#FFF" />
              <Text style={styles.ctaText}>See Details</Text>
            </View>
          </View>
        </View>
      </AnimatedPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 20,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Colors.dark.tint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeDropping: {
    backgroundColor: Colors.dark.accentGreen,
  },
  badgeText: {
    color: "#FFF",
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.8,
  },
  refreshNote: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  card: {
    height: 220,
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: Colors.dark.card,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  content: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    padding: 16,
  },
  title: {
    color: "#FFF",
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    lineHeight: 27,
    marginBottom: 6,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  metaText: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  ratingPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  typePill: {
    backgroundColor: "rgba(255,255,255,0.12)",
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  typePillText: {
    color: Colors.dark.textSecondary,
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
  },
  explanationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: 10,
  },
  explanation: {
    color: Colors.dark.tintLight,
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  ctaRow: {
    flexDirection: "row",
  },
  ctaButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.dark.tint,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  ctaText: {
    color: "#FFF",
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});
