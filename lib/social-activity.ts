import { getDeviceId, getDisplayName } from "./device-identity";
import { getApiUrl } from "./query-client";

export type ActivityType =
  | "watchlist_add"
  | "rated"
  | "currently_watching"
  | "season_complete"
  | "episode_watched";

export interface ActivityPayload {
  activityType: ActivityType;
  titleId: number;
  mediaType: "movie" | "tv";
  titleName?: string;
  posterPath?: string;
  rating?: number;
  seasonNumber?: number;
  episodeNumber?: number;
}

let lastPushed: Record<string, number> = {};

function throttleKey(payload: ActivityPayload): string {
  return `${payload.activityType}:${payload.titleId}:${payload.seasonNumber ?? ""}`;
}

export async function pushActivity(payload: ActivityPayload): Promise<void> {
  try {
    const key = throttleKey(payload);
    const now = Date.now();
    const lastTime = lastPushed[key] ?? 0;
    // Throttle: don't push same activity type+title more than once per 10 minutes
    if (now - lastTime < 10 * 60 * 1000) return;
    lastPushed[key] = now;

    const deviceId = await getDeviceId();
    const displayName = await getDisplayName();

    const apiUrl = getApiUrl();
    const url = new URL("/api/friends/activity", apiUrl);

    await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        deviceId,
        displayName: displayName ?? undefined,
        ...payload,
      }),
    });
  } catch {
    // Silent — social activity push should never break the main app
  }
}
