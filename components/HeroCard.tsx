import { useEffect } from "react";
import { StyleSheet, View, Pressable, Text, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { TMDBItem, getTitle, getBackdropUrl, getYear, getRatingColor } from "@/lib/types";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";

interface HeroCardProps {
  item: TMDBItem;
  onPress: () => void;
  index?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function HeroCard({ item, onPress, index = 0 }: HeroCardProps) {
  const { width } = useWindowDimensions();
  const backdropUrl = getBackdropUrl(item.backdrop_path, "w1280");
  const rating = item.vote_average;
  const isTablet = width >= 768;
  const cardWidth = isTablet ? Math.min(width * 0.6, 580) : width - 32;
  const cardHeight = isTablet ? 280 : 220;

  const scale = useSharedValue(1);
  const fadeIn = useSharedValue(0);

  useEffect(() => {
    const delay = Math.min(index * 120, 480);
    fadeIn.value = withTiming(1, { duration: 400 + delay, easing: Easing.out(Easing.cubic) });
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: fadeIn.value,
  }));

  const onPressIn = () => {
    scale.value = withSpring(0.96, { damping: 15, stiffness: 300 });
  };

  const onPressOut = () => {
    scale.value = withSpring(1, { damping: 12, stiffness: 200 });
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[
        styles.container,
        { width: cardWidth, height: cardHeight },
        animatedStyle,
      ]}
    >
      {backdropUrl ? (
        <Image
          source={{ uri: backdropUrl }}
          style={styles.backdrop}
          contentFit="cover"
          transition={400}
        />
      ) : (
        <View style={[styles.backdrop, styles.placeholderBackdrop]} />
      )}
      <LinearGradient
        colors={["transparent", "rgba(10,10,15,0.6)", "rgba(10,10,15,0.95)"]}
        locations={[0, 0.5, 1]}
        style={styles.gradient}
      />
      <View style={styles.content}>
        <Text style={[styles.title, isTablet && { fontSize: 26 }]} numberOfLines={2}>
          {getTitle(item)}
        </Text>
        <View style={styles.meta}>
          {getYear(item) ? (
            <Text style={styles.year}>{getYear(item)}</Text>
          ) : null}
          {rating > 0 && (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={14} color={getRatingColor(rating)} />
              <Text style={[styles.ratingText, { color: getRatingColor(rating) }]}>
                {rating.toFixed(1)}
              </Text>
            </View>
          )}
        </View>
        {item.overview ? (
          <Text style={[styles.overview, isTablet && { numberOfLines: 3 }]} numberOfLines={2}>
            {item.overview}
          </Text>
        ) : null}
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: "hidden",
    marginRight: 12,
    backgroundColor: Colors.dark.card,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  placeholderBackdrop: {
    backgroundColor: Colors.dark.surfaceElevated,
  },
  gradient: {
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
    lineHeight: 26,
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 6,
  },
  year: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  ratingText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  overview: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginTop: 6,
    lineHeight: 16,
  },
});
