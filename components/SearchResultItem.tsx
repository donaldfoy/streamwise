import { StyleSheet, View, Pressable, Text } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { TMDBItem, getTitle, getYear, getPosterUrl, getRatingColor, getMediaType } from "@/lib/types";
import Colors from "@/constants/colors";

interface SearchResultItemProps {
  item: TMDBItem;
  onPress: () => void;
}

export function SearchResultItem({ item, onPress }: SearchResultItemProps) {
  const posterUrl = getPosterUrl(item.poster_path, "w185");
  const rating = item.vote_average;
  const year = getYear(item);
  const mediaType = getMediaType(item);

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {posterUrl ? (
        <Image
          source={{ uri: posterUrl }}
          style={styles.poster}
          contentFit="cover"
          transition={200}
        />
      ) : (
        <View style={[styles.poster, styles.placeholder]}>
          <Ionicons name="film-outline" size={24} color={Colors.dark.textMuted} />
        </View>
      )}
      <View style={styles.info}>
        <Text style={styles.title} numberOfLines={2}>
          {getTitle(item)}
        </Text>
        <View style={styles.meta}>
          <View style={styles.typeBadge}>
            <Text style={styles.typeText}>
              {mediaType === "movie" ? "Movie" : "TV"}
            </Text>
          </View>
          {year ? <Text style={styles.year}>{year}</Text> : null}
          {rating > 0 && (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={12} color={getRatingColor(rating)} />
              <Text style={[styles.ratingVal, { color: getRatingColor(rating) }]}>
                {rating.toFixed(1)}
              </Text>
            </View>
          )}
        </View>
        {item.overview ? (
          <Text style={styles.overview} numberOfLines={2}>
            {item.overview}
          </Text>
        ) : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.dark.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  poster: {
    width: 60,
    height: 90,
    borderRadius: 8,
  },
  placeholder: {
    backgroundColor: Colors.dark.surfaceElevated,
    justifyContent: "center",
    alignItems: "center",
  },
  info: {
    flex: 1,
    gap: 4,
  },
  title: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    lineHeight: 20,
  },
  meta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  typeBadge: {
    backgroundColor: Colors.dark.tint,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  typeText: {
    color: "#FFF",
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
  },
  year: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  ratingVal: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  overview: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    lineHeight: 16,
  },
});
