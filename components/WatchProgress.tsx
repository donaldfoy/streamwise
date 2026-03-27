import { useState, useEffect, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  ShowProgress,
  getShowProgress,
  toggleEpisode,
  markSeasonWatched,
  unmarkSeasonWatched,
  getSeasonProgress,
  getTotalProgress,
} from "@/lib/watch-progress";
import Colors from "@/constants/colors";

interface SeasonInfo {
  season_number: number;
  episode_count: number;
  name: string;
}

interface EpisodeInfo {
  episode_number: number;
  name: string;
  air_date: string | null;
  overview: string;
  still_path: string | null;
}

interface SeasonDetail {
  episodes: EpisodeInfo[];
}

function ProgressBar({ percent }: { percent: number }) {
  return (
    <View style={barStyles.track}>
      <View
        style={[
          barStyles.fill,
          {
            width: `${Math.round(percent * 100)}%`,
            backgroundColor:
              percent >= 1 ? Colors.dark.accentGreen : Colors.dark.tint,
          },
        ]}
      />
    </View>
  );
}

const barStyles = StyleSheet.create({
  track: {
    height: 4,
    backgroundColor: Colors.dark.surface,
    borderRadius: 2,
    overflow: "hidden",
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
});

function EpisodeRow({
  episode,
  watched,
  onToggle,
}: {
  episode: EpisodeInfo;
  watched: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      style={({ pressed }) => [
        epStyles.row,
        watched && epStyles.rowWatched,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <View style={epStyles.checkCol}>
        <Ionicons
          name={watched ? "checkmark-circle" : "ellipse-outline"}
          size={22}
          color={watched ? Colors.dark.accentGreen : Colors.dark.textMuted}
        />
      </View>
      <View style={epStyles.info}>
        <Text style={epStyles.epNum}>E{episode.episode_number}</Text>
        <Text style={epStyles.epName} numberOfLines={1}>
          {episode.name}
        </Text>
      </View>
      {episode.air_date && (
        <Text style={epStyles.airDate}>
          {new Date(episode.air_date + "T00:00:00").toLocaleDateString(
            undefined,
            { month: "short", day: "numeric" }
          )}
        </Text>
      )}
    </Pressable>
  );
}

const epStyles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  rowWatched: {
    backgroundColor: "rgba(16,185,129,0.06)",
  },
  checkCol: {
    marginRight: 10,
  },
  info: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  epNum: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    minWidth: 28,
  },
  epName: {
    color: Colors.dark.text,
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    flex: 1,
  },
  airDate: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    marginLeft: 8,
  },
});

function SeasonCard({
  showId,
  season,
  progress,
  onProgressChange,
  defaultExpanded,
}: {
  showId: number;
  season: SeasonInfo;
  progress: ShowProgress;
  onProgressChange: (p: ShowProgress) => void;
  defaultExpanded: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const { data: seasonDetail, isLoading } = useQuery<SeasonDetail>({
    queryKey: [`/api/tv/${showId}/season/${season.season_number}`],
    enabled: expanded,
  });

  const sp = getSeasonProgress(
    progress,
    season.season_number,
    season.episode_count
  );
  const allWatched = sp.watched >= sp.total && sp.total > 0;

  const handleToggleSeason = async () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    let updated: ShowProgress;
    if (allWatched) {
      updated = await unmarkSeasonWatched(showId, season.season_number);
    } else {
      updated = await markSeasonWatched(
        showId,
        season.season_number,
        season.episode_count
      );
    }
    onProgressChange(updated);
  };

  const handleToggleEpisode = async (epNum: number) => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    const updated = await toggleEpisode(
      showId,
      season.season_number,
      epNum
    );
    onProgressChange(updated);
  };

  const watchedSet = new Set(
    progress.episodes
      .filter((e) => e.seasonNumber === season.season_number)
      .map((e) => e.episodeNumber)
  );

  return (
    <View style={cardStyles.card}>
      <Pressable
        onPress={() => setExpanded(!expanded)}
        style={cardStyles.header}
      >
        <View style={cardStyles.headerLeft}>
          <Ionicons
            name={expanded ? "chevron-down" : "chevron-forward"}
            size={16}
            color={Colors.dark.textMuted}
          />
          <Text style={cardStyles.seasonName}>{season.name}</Text>
          <Text style={cardStyles.epCount}>
            {sp.watched}/{sp.total}
          </Text>
        </View>
        <Pressable
          onPress={handleToggleSeason}
          hitSlop={8}
          style={({ pressed }) => [
            cardStyles.markAllBtn,
            allWatched && cardStyles.markAllBtnActive,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons
            name={allWatched ? "checkmark-done" : "checkmark-done-outline"}
            size={16}
            color={allWatched ? Colors.dark.accentGreen : Colors.dark.textMuted}
          />
          <Text
            style={[
              cardStyles.markAllText,
              allWatched && { color: Colors.dark.accentGreen },
            ]}
          >
            {allWatched ? "Done" : "All"}
          </Text>
        </Pressable>
      </Pressable>

      <ProgressBar percent={sp.percent} />

      {expanded && (
        <View style={cardStyles.episodeList}>
          {isLoading ? (
            <ActivityIndicator
              size="small"
              color={Colors.dark.tint}
              style={{ paddingVertical: 16 }}
            />
          ) : seasonDetail?.episodes ? (
            seasonDetail.episodes.map((ep) => (
              <EpisodeRow
                key={ep.episode_number}
                episode={ep}
                watched={watchedSet.has(ep.episode_number)}
                onToggle={() => handleToggleEpisode(ep.episode_number)}
              />
            ))
          ) : (
            <Text style={cardStyles.noEps}>No episodes found</Text>
          )}
        </View>
      )}
    </View>
  );
}

const cardStyles = StyleSheet.create({
  card: {
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.dark.border,
    overflow: "hidden",
    padding: 12,
    gap: 8,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
  },
  seasonName: {
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
  },
  epCount: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  markAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: Colors.dark.surface,
  },
  markAllBtnActive: {
    backgroundColor: "rgba(16,185,129,0.1)",
  },
  markAllText: {
    color: Colors.dark.textMuted,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  episodeList: {
    marginTop: 4,
  },
  noEps: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    paddingVertical: 12,
  },
});

export default function WatchProgressSection({
  showId,
  seasons,
  totalEpisodes,
}: {
  showId: number;
  seasons: SeasonInfo[];
  totalEpisodes: number;
}) {
  const [progress, setProgress] = useState<ShowProgress>({
    showId,
    episodes: [],
  });

  useEffect(() => {
    getShowProgress(showId).then(setProgress);
  }, [showId]);

  const [sectionExpanded, setSectionExpanded] = useState(false);

  const total = getTotalProgress(progress, totalEpisodes);
  const displaySeasons = seasons.filter(
    (s) => s.season_number > 0 && s.episode_count > 0
  );

  if (displaySeasons.length === 0) return null;

  return (
    <View style={sectionStyles.container}>
      <Pressable
        onPress={() => setSectionExpanded(!sectionExpanded)}
        style={sectionStyles.headerRow}
      >
        <View style={sectionStyles.titleRow}>
          <Ionicons
            name={sectionExpanded ? "chevron-down" : "chevron-forward"}
            size={18}
            color={Colors.dark.textMuted}
          />
          <Text style={sectionStyles.title}>Watch Progress</Text>
          <Text style={sectionStyles.totalCount}>
            {total.watched}/{total.total} episodes
          </Text>
        </View>
        {total.total > 0 && (
          <Text
            style={[
              sectionStyles.percentText,
              total.percent >= 1 && { color: Colors.dark.accentGreen },
            ]}
          >
            {Math.round(total.percent * 100)}%
          </Text>
        )}
      </Pressable>
      <View style={{ paddingHorizontal: 16 }}>
        <ProgressBar percent={total.percent} />
      </View>
      {sectionExpanded && (
        <View style={sectionStyles.seasonList}>
          {displaySeasons.map((s) => (
            <SeasonCard
              key={s.season_number}
              showId={showId}
              season={s}
              progress={progress}
              onProgressChange={setProgress}
              defaultExpanded={false}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const sectionStyles = StyleSheet.create({
  container: {
    marginTop: 28,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  title: {
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  totalCount: {
    color: Colors.dark.textMuted,
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
  percentText: {
    color: Colors.dark.tintLight,
    fontSize: 15,
    fontFamily: "Inter_700Bold",
  },
  seasonList: {
    paddingHorizontal: 16,
    gap: 10,
    marginTop: 12,
  },
});
