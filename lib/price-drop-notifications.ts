import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { getWatchlist } from "./watchlist";
import { getSelectedServices } from "./streaming-services";
import { apiRequest } from "./query-client";
import { getTitle, getMediaType } from "./types";

const PROVIDER_SNAPSHOT_KEY = "streamwise_provider_snapshot";
const PRICE_DROP_ENABLED_KEY = "streamwise_price_drop_enabled";

interface ProviderInfo {
  id: number;
  name: string;
}

interface ProviderSnapshot {
  flatrate: ProviderInfo[];
  ads: ProviderInfo[];
  free: ProviderInfo[];
  rent: ProviderInfo[];
  buy: ProviderInfo[];
}

type SnapshotMap = Record<string, ProviderSnapshot>;

async function getSnapshot(): Promise<SnapshotMap> {
  try {
    const raw = await AsyncStorage.getItem(PROVIDER_SNAPSHOT_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function saveSnapshot(snapshot: SnapshotMap): Promise<void> {
  try {
    await AsyncStorage.setItem(PROVIDER_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {}
}

export async function isPriceDropEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(PRICE_DROP_ENABLED_KEY);
    return raw === "true";
  } catch {
    return false;
  }
}

export async function setPriceDropEnabled(enabled: boolean): Promise<void> {
  try {
    if (enabled && Platform.OS !== "web") {
      const { status: existing } = await Notifications.getPermissionsAsync();
      if (existing !== "granted") {
        const { status } = await Notifications.requestPermissionsAsync();
        if (status !== "granted") return;
      }
    }
    await AsyncStorage.setItem(PRICE_DROP_ENABLED_KEY, enabled ? "true" : "false");
  } catch {}
}

function wasStreamingOnMyServices(
  snapshot: ProviderSnapshot | undefined,
  myServiceIds: Set<number>
): boolean {
  if (!snapshot) return false;
  const streamingIds = [
    ...(snapshot.flatrate || []),
    ...(snapshot.ads || []),
    ...(snapshot.free || []),
  ];
  return streamingIds.some((p) => myServiceIds.has(p.id));
}

function isNowStreamingOnMyServices(
  current: ProviderSnapshot,
  myServiceIds: Set<number>
): { streaming: boolean; serviceName: string | null } {
  const streamingProviders = [
    ...(current.flatrate || []),
    ...(current.ads || []),
    ...(current.free || []),
  ];
  const match = streamingProviders.find((p) => myServiceIds.has(p.id));
  return { streaming: !!match, serviceName: match?.name || null };
}

export async function checkPriceDrops(): Promise<void> {
  try {
    const enabled = await isPriceDropEnabled();
    if (!enabled) return;
    if (Platform.OS === "web") return;

    const [watchlist, myServices] = await Promise.all([
      getWatchlist(),
      getSelectedServices(),
    ]);

    if (watchlist.length === 0 || myServices.length === 0) return;

    const myServiceIds = new Set(myServices);
    const items = watchlist.map((item) => ({
      id: item.id,
      type: getMediaType(item),
    }));

    const res = await apiRequest("POST", "/api/watch-providers/batch", { items });
    const { providers } = (await res.json()) as { providers: Record<string, ProviderSnapshot> };

    const oldSnapshot = await getSnapshot();
    const newSnapshot: SnapshotMap = {};

    for (const item of watchlist) {
      const type = getMediaType(item);
      const key = `${type}:${item.id}`;
      const current = providers[key];
      if (!current) continue;

      newSnapshot[key] = current;
      const old = oldSnapshot[key];

      const wasStreaming = wasStreamingOnMyServices(old, myServiceIds);
      const { streaming: nowStreaming, serviceName } = isNowStreamingOnMyServices(current, myServiceIds);

      // Fire whenever a title transitions from not-streaming → streaming,
      // regardless of whether it was in theaters, rent/buy only, or had no
      // providers at all (e.g. pure theatrical release hitting a service).
      // Require an existing snapshot (old !== undefined) so we don't fire on
      // the very first check after a title is added to the watchlist.
      if (!wasStreaming && nowStreaming && old !== undefined) {
        const title = getTitle(item);
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `Now Streaming: ${title}`,
            body: serviceName
              ? `${title} is now available on ${serviceName}!`
              : `${title} is now available to stream!`,
            data: { itemId: item.id, type },
            sound: true,
          },
          trigger: null,
        });
      }
    }

    await saveSnapshot(newSnapshot);
  } catch {}
}
