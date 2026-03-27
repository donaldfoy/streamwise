import { useEffect } from "react";
import { StyleSheet, View, ViewStyle, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  interpolate,
} from "react-native-reanimated";
import Colors from "@/constants/colors";

interface ShimmerProps {
  width: number;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export function Shimmer({ width, height, borderRadius = 8, style }: ShimmerProps) {
  const animation = useSharedValue(0);

  useEffect(() => {
    animation.value = withRepeat(withTiming(1, { duration: 1200 }), -1, true);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(animation.value, [0, 1], [0.3, 0.7]),
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: Colors.dark.surfaceElevated,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function PosterShimmer({ size = "medium" }: { size?: "small" | "medium" | "large" }) {
  const dims = { small: { w: 110, h: 165 }, medium: { w: 140, h: 210 }, large: { w: 160, h: 240 } };
  const { w, h } = dims[size];
  return (
    <View style={{ marginRight: 12 }}>
      <Shimmer width={w} height={h} borderRadius={12} />
      <Shimmer width={w - 20} height={14} borderRadius={4} style={{ marginTop: 8 }} />
    </View>
  );
}

export function HeroShimmer() {
  const { width } = Dimensions.get("window");
  const isTablet = width >= 768;
  return (
    <Shimmer
      width={isTablet ? Math.min(width * 0.6, 580) : width - 32}
      height={isTablet ? 280 : 220}
      borderRadius={16}
      style={{ marginRight: 12 }}
    />
  );
}
