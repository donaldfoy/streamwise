import { useEffect } from "react";
import { StyleSheet, View, Pressable, Text } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withDelay,
  withTiming,
  Easing,
} from "react-native-reanimated";
import { TMDBItem, getTitle, getPosterUrl, getRatingColor } from "@/lib/types";
import Colors from "@/constants/colors";

interface PosterCardProps {
  item: TMDBItem;
  onPress: () => void;
  size?: "small" | "medium" | "large";
  showRating?: boolean;
  showTitle?: boolean;
  index?: number;
}

const SIZES = {
  small: { width: 110, height: 165 },
  medium: { width: 140, height: 210 },
  large: { width: 160, height: 240 },
};

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function PosterCard({
  item,
  onPress,
  size = "medium",
  showRating = true,
  showTitle = true,
  index = 0,
}: PosterCardProps) {
  const { width, height } = SIZES[size];
  const posterUrl = getPosterUrl(item.poster_path);
  const rating = item.vote_average;

  const scale = useSharedValue(1);
  const fadeIn = useSharedValue(0);
  const slideIn = useSharedValue(20);

  useEffect(() => {
    const delay = Math.min(index * 80, 400);
    fadeIn.value = withDelay(delay, withTiming(1, { duration: 350, easing: Easing.out(Easing.cubic) }));
    slideIn.value = withDelay(delay, withTiming(0, { duration: 350, easing: Easing.out(Easing.cubic) }));
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateY: slideIn.value }],
    opacity: fadeIn.value,
  }));

  const onPressIn = () => {
    scale.value = withSpring(0.94, { damping: 15, stiffness: 300 });
  };

  const onPressOut = () => {
    scale.value = withSpring(1, { damping: 12, stiffness: 200 });
  };

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      style={[styles.container, { width }, animatedStyle]}
    >
      <View style={[styles.posterWrap, { width, height }]}>
        {posterUrl ? (
          <Image
            source={{ uri: posterUrl }}
            style={[styles.poster, { width, height }]}
            contentFit="cover"
            transition={300}
          />
        ) : (
          <View style={[styles.placeholder, { width, height }]}>
            <Text style={styles.placeholderText}>No Image</Text>
          </View>
        )}
        {showRating && rating > 0 && (
          <View style={[styles.ratingBadge, { backgroundColor: getRatingColor(rating) }]}>
            <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
          </View>
        )}
        {item.original_language && item.original_language !== "en" && (
          <View style={styles.langBadge}>
            <Text style={styles.langText}>{item.original_language.toUpperCase()}</Text>
          </View>
        )}
        <LinearGradient
          colors={["transparent", "rgba(0,0,0,0.8)"]}
          style={styles.gradient}
        />
      </View>
      {showTitle && (
        <Text style={styles.title} numberOfLines={2}>
          {getTitle(item)}
        </Text>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  container: {
    marginRight: 12,
  },
  posterWrap: {
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: Colors.dark.poster,
  },
  poster: {
    borderRadius: 12,
  },
  placeholder: {
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 12,
  },
  placeholderText: {
    color: Colors.dark.textMuted,
    fontSize: 12,
  },
  ratingBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    zIndex: 2,
  },
  ratingText: {
    color: "#FFF",
    fontSize: 11,
    fontFamily: "Inter_700Bold",
  },
  langBadge: {
    position: "absolute",
    top: 8,
    left: 8,
    backgroundColor: "rgba(245,158,11,0.85)",
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 5,
    zIndex: 2,
  },
  langText: {
    color: "#FFF",
    fontSize: 10,
    fontFamily: "Inter_700Bold",
  },
  gradient: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
  },
  title: {
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    marginTop: 6,
    lineHeight: 17,
  },
});
