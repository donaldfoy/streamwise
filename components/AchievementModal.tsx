import { useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  Modal,
  Pressable,
  Platform,
  Animated,
} from "react-native";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import Colors from "@/constants/colors";
import { Achievement } from "@/lib/achievements";
import { MedalBadge } from "./MedalBadge";

interface AchievementModalProps {
  achievement: Achievement | null;
  visible: boolean;
  onClose: () => void;
}

export function AchievementModal({ achievement, visible, onClose }: AchievementModalProps) {
  const scaleAnim = useRef(new Animated.Value(0.3)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const shimmerAnim = useRef(new Animated.Value(0)).current;
  const starAnims = useRef(
    Array.from({ length: 6 }, () => ({
      opacity: new Animated.Value(0),
      scale: new Animated.Value(0),
      translateY: new Animated.Value(0),
    }))
  ).current;

  useEffect(() => {
    if (visible && achievement) {
      scaleAnim.setValue(0.3);
      opacityAnim.setValue(0);
      shimmerAnim.setValue(0);
      starAnims.forEach((s) => {
        s.opacity.setValue(0);
        s.scale.setValue(0);
        s.translateY.setValue(0);
      });

      if (Platform.OS !== "web") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }

      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          useNativeDriver: true,
          tension: 200,
          friction: 12,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        Animated.loop(
          Animated.sequence([
            Animated.timing(shimmerAnim, {
              toValue: 1,
              duration: 2000,
              useNativeDriver: true,
            }),
            Animated.timing(shimmerAnim, {
              toValue: 0,
              duration: 2000,
              useNativeDriver: true,
            }),
          ])
        ).start();

        starAnims.forEach((s, i) => {
          Animated.sequence([
            Animated.delay(i * 100),
            Animated.parallel([
              Animated.spring(s.scale, {
                toValue: 1,
                useNativeDriver: true,
                tension: 300,
                friction: 8,
              }),
              Animated.timing(s.opacity, {
                toValue: 1,
                duration: 300,
                useNativeDriver: true,
              }),
            ]),
            Animated.parallel([
              Animated.timing(s.opacity, {
                toValue: 0,
                duration: 800,
                useNativeDriver: true,
              }),
              Animated.timing(s.translateY, {
                toValue: -20,
                duration: 800,
                useNativeDriver: true,
              }),
            ]),
          ]).start();
        });
      });
    }
  }, [visible, achievement]);

  if (!achievement) return null;

  const starPositions = [
    { top: "10%", left: "10%" },
    { top: "15%", right: "12%" },
    { top: "35%", left: "5%" },
    { top: "30%", right: "8%" },
    { top: "55%", left: "15%" },
    { top: "50%", right: "15%" },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={onClose}
    >
      <Pressable style={s.overlay} onPress={onClose}>
        <Animated.View
          style={[
            s.card,
            {
              transform: [{ scale: scaleAnim }],
              opacity: opacityAnim,
            },
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()} style={s.cardInner}>
            <LinearGradient
              colors={[achievement.color + "15", "transparent", achievement.color + "08"] as [string, string, ...string[]]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
            />

            <View style={[s.topAccent, { backgroundColor: achievement.color }]} />

            {starAnims.map((anim, i) => {
              const pos = starPositions[i];
              return (
                <Animated.Text
                  key={i}
                  style={[
                    s.sparkle,
                    pos as any,
                    {
                      opacity: anim.opacity,
                      transform: [
                        { scale: anim.scale },
                        { translateY: anim.translateY },
                      ],
                    },
                  ]}
                >
                  ✦
                </Animated.Text>
              );
            })}

            <Animated.View
              style={[
                s.medalWrap,
                {
                  opacity: shimmerAnim.interpolate({
                    inputRange: [0, 0.5, 1],
                    outputRange: [1, 0.85, 1],
                  }),
                },
              ]}
            >
              <MedalBadge
                icon={achievement.icon}
                color={achievement.color}
                size="large"
                unlocked
              />
            </Animated.View>

            <Text style={s.celebrationText}>Achievement Unlocked!</Text>
            <Text style={[s.title, { color: achievement.color }]}>
              {achievement.title}
            </Text>
            <Text style={s.description}>{achievement.description}</Text>

            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                s.btn,
                { opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <LinearGradient
                colors={[achievement.color, achievement.color + "CC"] as [string, string, ...string[]]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={s.btnGradient}
              >
                <Text style={s.btnText}>Awesome!</Text>
              </LinearGradient>
            </Pressable>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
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
    padding: 32,
    alignItems: "center",
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: "hidden",
  },
  topAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    opacity: 0.8,
  },
  sparkle: {
    position: "absolute",
    fontSize: 14,
    color: "#F59E0B",
  },
  medalWrap: {
    marginBottom: 20,
    marginTop: 8,
  },
  celebrationText: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 2,
    marginBottom: 8,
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
    marginBottom: 28,
  },
  btn: {
    borderRadius: 14,
    overflow: "hidden",
    width: "100%",
  },
  btnGradient: {
    paddingVertical: 15,
    alignItems: "center",
    borderRadius: 14,
  },
  btnText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "Inter_700Bold",
  },
});
