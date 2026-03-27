import { useState, useRef, useEffect, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  Platform,
  PanResponder,
  Animated,
  LayoutChangeEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Colors from "@/constants/colors";

interface RatingModalProps {
  visible: boolean;
  title: string;
  currentRating?: number;
  onSubmit: (rating: number) => void;
  onRemove?: () => void;
  onClose: () => void;
}

function getRatingColor(rating: number): string {
  if (rating <= 2) return "#EF4444";
  if (rating <= 4) return "#F97316";
  if (rating <= 5) return "#F59E0B";
  if (rating <= 7) return "#10B981";
  if (rating <= 9) return "#6366F1";
  return "#8B5CF6";
}

const THUMB_SIZE = 28;

export function RatingModal({
  visible,
  title,
  currentRating,
  onSubmit,
  onRemove,
  onClose,
}: RatingModalProps) {
  const [rating, setRating] = useState<number>(currentRating || 5);
  const trackWidthRef = useRef(0);
  const trackPageXRef = useRef(0);
  const lastHapticRating = useRef(rating);
  const thumbAnim = useRef(new Animated.Value(0)).current;

  const ratingToPosition = useCallback((r: number): number => {
    if (trackWidthRef.current <= 0) return 0;
    return ((r - 1) / 9) * trackWidthRef.current;
  }, []);

  const positionToRating = useCallback((x: number): number => {
    if (trackWidthRef.current <= 0) return 5;
    const clamped = Math.max(0, Math.min(trackWidthRef.current, x));
    return Math.max(1, Math.min(10, Math.round((clamped / trackWidthRef.current) * 9 + 1)));
  }, []);

  const animateThumbTo = useCallback((r: number) => {
    const pos = ratingToPosition(r);
    Animated.spring(thumbAnim, {
      toValue: pos,
      useNativeDriver: false,
      tension: 300,
      friction: 20,
    }).start();
  }, [thumbAnim, ratingToPosition]);

  const snapThumbTo = useCallback((r: number) => {
    thumbAnim.setValue(ratingToPosition(r));
  }, [thumbAnim, ratingToPosition]);

  useEffect(() => {
    if (visible) {
      const val = currentRating || 5;
      setRating(val);
      lastHapticRating.current = val;
      setTimeout(() => snapThumbTo(val), 50);
    }
  }, [visible, currentRating, snapThumbTo]);

  const updateRating = useCallback((pageX: number, animate: boolean) => {
    const localX = pageX - trackPageXRef.current;
    const newRating = positionToRating(localX);
    setRating(newRating);
    if (animate) {
      animateThumbTo(newRating);
    } else {
      snapThumbTo(newRating);
    }
    if (Platform.OS !== "web" && newRating !== lastHapticRating.current) {
      lastHapticRating.current = newRating;
      Haptics.selectionAsync();
    }
  }, [positionToRating, animateThumbTo, snapThumbTo]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        updateRating(evt.nativeEvent.pageX, true);
      },
      onPanResponderMove: (evt) => {
        updateRating(evt.nativeEvent.pageX, false);
      },
      onPanResponderRelease: (evt) => {
        updateRating(evt.nativeEvent.pageX, true);
      },
    })
  ).current;

  const onTrackLayout = (e: LayoutChangeEvent) => {
    trackWidthRef.current = e.nativeEvent.layout.width;
    snapThumbTo(rating);
    (e.target as any)?.measureInWindow?.((x: number) => {
      trackPageXRef.current = x;
    });
  };

  const handleTrackRef = useCallback((ref: View | null) => {
    if (ref) {
      ref.measureInWindow?.((x: number) => {
        trackPageXRef.current = x;
      });
    }
  }, []);

  const handleSubmit = () => {
    onSubmit(rating);
  };

  const ratingLabels: Record<number, string> = {
    1: "Terrible",
    2: "Awful",
    3: "Bad",
    4: "Poor",
    5: "Meh",
    6: "Okay",
    7: "Good",
    8: "Great",
    9: "Amazing",
    10: "Masterpiece",
  };

  const fillPercent = ((rating - 1) / 9) * 100;
  const color = getRatingColor(rating);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={s.overlay} onPress={onClose}>
        <Pressable style={s.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={s.handle} />

          <Ionicons name="eye" size={28} color={Colors.dark.tint} style={{ alignSelf: "center" as const, marginBottom: 4 }} />
          <Text style={s.heading}>Rate This</Text>
          <Text style={s.titleText} numberOfLines={2}>{title}</Text>

          <Text style={[s.bigRating, { color }]}>{rating}</Text>
          <Text style={[s.ratingLabel, { color }]}>{ratingLabels[rating]}</Text>

          <View style={s.sliderWrap}>
            <Text style={s.sliderMin}>1</Text>
            <View
              ref={handleTrackRef}
              style={s.trackContainer}
              onLayout={onTrackLayout}
              {...panResponder.panHandlers}
            >
              <View style={s.track}>
                <View style={[s.trackFill, { width: `${fillPercent}%`, backgroundColor: color }]} />
              </View>
              <Animated.View
                style={[
                  s.thumb,
                  {
                    transform: [{ translateX: thumbAnim }],
                    backgroundColor: color,
                    shadowColor: color,
                  },
                ]}
              />
              <View style={s.tickRow}>
                {Array.from({ length: 10 }, (_, i) => (
                  <Pressable
                    key={i}
                    onPress={() => {
                      const newRating = i + 1;
                      setRating(newRating);
                      animateThumbTo(newRating);
                      if (Platform.OS !== "web") Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }}
                    hitSlop={{ top: 12, bottom: 12, left: 4, right: 4 }}
                  >
                    <View
                      style={[
                        s.tick,
                        i + 1 === rating && { backgroundColor: color, height: 8 },
                      ]}
                    />
                  </Pressable>
                ))}
              </View>
            </View>
            <Text style={s.sliderMax}>10</Text>
          </View>

          <Pressable
            onPress={handleSubmit}
            style={({ pressed }) => [
              s.submitBtn,
              { backgroundColor: color, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Ionicons name="checkmark" size={20} color="#FFF" />
            <Text style={s.submitText}>
              {currentRating ? "Update Rating" : "Mark as Watched"}
            </Text>
          </Pressable>

          {currentRating && onRemove && (
            <Pressable
              onPress={onRemove}
              style={({ pressed }) => [
                s.removeBtn,
                { opacity: pressed ? 0.7 : 1 },
              ]}
            >
              <Ionicons name="trash-outline" size={16} color={Colors.dark.accentRed} />
              <Text style={s.removeText}>Remove from Watched</Text>
            </Pressable>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  sheet: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: Colors.dark.surface,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.dark.border,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dark.textMuted,
    alignSelf: "center",
    marginBottom: 16,
  },
  heading: {
    color: Colors.dark.text,
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    marginBottom: 4,
  },
  titleText: {
    color: Colors.dark.textSecondary,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    textAlign: "center",
    marginBottom: 16,
  },
  bigRating: {
    fontSize: 56,
    fontFamily: "Inter_700Bold",
    textAlign: "center",
    lineHeight: 64,
  },
  ratingLabel: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
    marginBottom: 24,
  },
  sliderWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
    paddingHorizontal: 4,
  },
  sliderMin: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    width: 18,
    textAlign: "center",
  },
  sliderMax: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    width: 18,
    textAlign: "center",
  },
  trackContainer: {
    flex: 1,
    height: 44,
    justifyContent: "center",
    position: "relative",
  },
  track: {
    height: 6,
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 3,
    overflow: "hidden",
  },
  trackFill: {
    height: 6,
    borderRadius: 3,
  },
  thumb: {
    position: "absolute",
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    left: -(THUMB_SIZE / 2),
    top: (44 - THUMB_SIZE) / 2,
    borderWidth: 3,
    borderColor: "#FFF",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
  tickRow: {
    position: "absolute",
    top: 30,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  tick: {
    width: 2,
    height: 5,
    borderRadius: 1,
    backgroundColor: Colors.dark.border,
  },
  submitBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 12,
    paddingVertical: 14,
  },
  submitText: {
    color: "#FFF",
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  removeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 12,
    paddingVertical: 10,
  },
  removeText: {
    color: Colors.dark.accentRed,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
});
