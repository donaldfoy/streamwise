import { View, StyleSheet, Platform } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

interface MedalBadgeProps {
  icon: string;
  color: string;
  size?: "small" | "medium" | "large";
  unlocked?: boolean;
}

const SIZES = {
  small: { outer: 50, ring: 3, icon: 18 },
  medium: { outer: 68, ring: 4, icon: 26 },
  large: { outer: 104, ring: 5, icon: 42 },
};

function hexToRgb(hex: string) {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return { r: 100, g: 100, b: 200 };
  return {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16),
  };
}

function lighten(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${Math.min(255, r + Math.round((255 - r) * amount))}, ${Math.min(255, g + Math.round((255 - g) * amount))}, ${Math.min(255, b + Math.round((255 - b) * amount))})`;
}

function darken(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgb(${Math.round(r * (1 - amount))}, ${Math.round(g * (1 - amount))}, ${Math.round(b * (1 - amount))})`;
}

function desaturate(hex: string, amount: number): string {
  const { r, g, b } = hexToRgb(hex);
  const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
  const nr = Math.round(r + (gray - r) * amount);
  const ng = Math.round(g + (gray - g) * amount);
  const nb = Math.round(b + (gray - b) * amount);
  return `rgb(${nr}, ${ng}, ${nb})`;
}

export function MedalBadge({ icon, color, size = "medium", unlocked = true }: MedalBadgeProps) {
  const dim = SIZES[size];
  const baseColor = unlocked ? color : desaturate(color, 0.7);
  const innerSize = dim.outer - dim.ring * 2 - 4;

  const ringLight = lighten(baseColor, 0.45);
  const ringMid = baseColor;
  const ringDark = darken(baseColor, 0.4);

  const faceTop = darken(baseColor, 0.35);
  const faceBottom = darken(baseColor, 0.65);

  const iconColor = unlocked ? "#FFFFFF" : "rgba(255,255,255,0.5)";
  const glowOpacity = unlocked ? 0.35 : 0;

  const shadowStyle = Platform.OS === "web"
    ? { boxShadow: unlocked
        ? `0 0 ${dim.outer * 0.4}px ${color}40, 0 4px 12px rgba(0,0,0,0.5)`
        : `0 2px 8px rgba(0,0,0,0.4)` }
    : {};

  const ribbonH = size === "small" ? 10 : size === "medium" ? 14 : 20;
  const ribbonW = size === "small" ? 8 : size === "medium" ? 11 : 16;

  return (
    <View style={{ width: dim.outer + 6, height: dim.outer + (size === "small" ? 4 : ribbonH - 2), alignItems: "center" }}>
      {size !== "small" && (
        <View style={{ position: "absolute", bottom: 0, flexDirection: "row", gap: dim.outer * 0.18, zIndex: 0 }}>
          <View style={{
            width: ribbonW,
            height: ribbonH,
            backgroundColor: unlocked ? darken(color, 0.15) : "rgba(100,100,120,0.5)",
            borderBottomLeftRadius: 3,
            borderBottomRightRadius: 1,
            transform: [{ rotate: "-15deg" }],
          }} />
          <View style={{
            width: ribbonW,
            height: ribbonH,
            backgroundColor: unlocked ? darken(color, 0.3) : "rgba(80,80,100,0.5)",
            borderBottomLeftRadius: 1,
            borderBottomRightRadius: 3,
            transform: [{ rotate: "15deg" }],
          }} />
        </View>
      )}

      <View style={[{ width: dim.outer, height: dim.outer, borderRadius: dim.outer / 2, overflow: "hidden", zIndex: 1 }, shadowStyle]}>
        <LinearGradient
          colors={[ringLight, ringMid, ringDark] as [string, string, ...string[]]}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        <View style={{
          position: "absolute",
          top: dim.ring + 2,
          left: dim.ring + 2,
          width: innerSize,
          height: innerSize,
          borderRadius: innerSize / 2,
          overflow: "hidden",
        }}>
          <LinearGradient
            colors={[faceTop, faceBottom] as [string, string, ...string[]]}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />

          <View style={{
            position: "absolute",
            top: 0,
            left: innerSize * 0.15,
            right: innerSize * 0.15,
            height: innerSize * 0.45,
            backgroundColor: unlocked ? "rgba(255,255,255,0.1)" : "rgba(255,255,255,0.03)",
            borderBottomLeftRadius: innerSize,
            borderBottomRightRadius: innerSize,
          }} />
        </View>

        <View style={{
          ...StyleSheet.absoluteFillObject,
          justifyContent: "center",
          alignItems: "center",
        }}>
          <Ionicons
            name={icon as any}
            size={dim.icon}
            color={iconColor}
            style={unlocked ? {
              textShadow: "0px 1px 4px rgba(0,0,0,0.6)",
            } : undefined}
          />
        </View>

        {unlocked && (
          <View style={{
            position: "absolute",
            top: dim.ring,
            left: dim.outer * 0.3,
            right: dim.outer * 0.3,
            height: 1,
            backgroundColor: "rgba(255,255,255,0.25)",
          }} />
        )}
      </View>

      {unlocked && glowOpacity > 0 && (
        <View style={{
          position: "absolute",
          top: -4,
          left: -4,
          right: -4,
          bottom: -4,
          borderRadius: (dim.outer + 14) / 2,
          backgroundColor: color + "18",
          zIndex: 0,
        }} />
      )}
    </View>
  );
}
