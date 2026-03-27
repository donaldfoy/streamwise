import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "@/lib/query-client";
import { getDeviceId } from "@/lib/device-identity";

const SYNC_CODE_KEY = "streamwise_sync_code";
const SYNC_ENABLED_KEY = "streamwise_sync_enabled";
const LAST_SYNC_KEY = "streamwise_last_sync";

const SYNCED_KEYS = [
  "streamwise_watchlist",
  "streamwise_watched",
  "streamwise_liked",
  "streamwise_disliked",
  "streamwise_streaming_services",
];

export async function getSyncCode(): Promise<string | null> {
  return AsyncStorage.getItem(SYNC_CODE_KEY);
}

export async function setSyncCode(code: string): Promise<void> {
  await AsyncStorage.setItem(SYNC_CODE_KEY, code);
}

export async function clearSyncCode(): Promise<void> {
  await AsyncStorage.multiRemove([SYNC_CODE_KEY, SYNC_ENABLED_KEY, LAST_SYNC_KEY]);
}

export async function isSyncEnabled(): Promise<boolean> {
  const val = await AsyncStorage.getItem(SYNC_ENABLED_KEY);
  return val === "true";
}

export async function setSyncEnabled(enabled: boolean): Promise<void> {
  await AsyncStorage.setItem(SYNC_ENABLED_KEY, enabled ? "true" : "false");
}

export async function getLastSyncTime(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_SYNC_KEY);
}

async function gatherLocalData(): Promise<Record<string, string>> {
  const data: Record<string, string> = {};
  for (const key of SYNCED_KEYS) {
    const val = await AsyncStorage.getItem(key);
    if (val) {
      data[key] = val;
    }
  }
  return data;
}

async function applyRemoteData(data: Record<string, string>): Promise<void> {
  const pairs: [string, string][] = Object.entries(data).filter(
    ([key]) => SYNCED_KEYS.includes(key)
  );
  if (pairs.length > 0) {
    await AsyncStorage.multiSet(pairs);
  }
}

function mergeArrayData(localStr: string | undefined, remoteStr: string | undefined, idField: string): string {
  if (!localStr && !remoteStr) return "[]";
  if (!localStr) return remoteStr!;
  if (!remoteStr) return localStr;

  try {
    const local = JSON.parse(localStr);
    const remote = JSON.parse(remoteStr);
    if (!Array.isArray(local) || !Array.isArray(remote)) return localStr;

    const seen = new Set<number | string>();
    const merged: any[] = [];

    const getItemId = (item: any): number | string => {
      if (typeof item === "number") return item;
      if (item && typeof item === "object") {
        if (item[idField] !== undefined) return item[idField];
        if (item.item && item.item[idField] !== undefined) return item.item[idField];
      }
      return JSON.stringify(item);
    };

    for (const item of local) {
      const id = getItemId(item);
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(item);
      }
    }

    for (const item of remote) {
      const id = getItemId(item);
      if (!seen.has(id)) {
        seen.add(id);
        merged.push(item);
      }
    }

    return JSON.stringify(merged);
  } catch {
    return localStr;
  }
}

function mergeData(local: Record<string, string>, remote: Record<string, string>): Record<string, string> {
  const merged: Record<string, string> = {};

  merged["streamwise_watchlist"] = mergeArrayData(local["streamwise_watchlist"], remote["streamwise_watchlist"], "id");
  merged["streamwise_watched"] = mergeArrayData(local["streamwise_watched"], remote["streamwise_watched"], "id");
  merged["streamwise_liked"] = mergeArrayData(local["streamwise_liked"], remote["streamwise_liked"], "id");
  merged["streamwise_disliked"] = mergeArrayData(local["streamwise_disliked"], remote["streamwise_disliked"], "id");

  const localServices = local["streamwise_streaming_services"];
  const remoteServices = remote["streamwise_streaming_services"];
  if (localServices || remoteServices) {
    try {
      const ls = localServices ? JSON.parse(localServices) : [];
      const rs = remoteServices ? JSON.parse(remoteServices) : [];
      const serviceSet = new Set<number>([...ls, ...rs]);
      merged["streamwise_streaming_services"] = JSON.stringify(Array.from(serviceSet));
    } catch {
      merged["streamwise_streaming_services"] = localServices || remoteServices || "[]";
    }
  }

  return merged;
}

export async function enableSync(): Promise<{ code: string }> {
  const deviceId = await getDeviceId();
  const baseUrl = getApiUrl();
  const url = new URL("/api/sync/enable", baseUrl);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId }),
  });

  if (!res.ok) throw new Error("Failed to enable sync");
  const { syncCode } = await res.json();

  await setSyncCode(syncCode);
  await setSyncEnabled(true);

  const localData = await gatherLocalData();
  await pushData(syncCode, localData);

  return { code: syncCode };
}

export async function linkDevice(code: string): Promise<void> {
  const deviceId = await getDeviceId();
  const baseUrl = getApiUrl();
  const url = new URL("/api/sync/link", baseUrl);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ syncCode: code.toUpperCase().trim(), deviceId }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Invalid code" }));
    throw new Error(err.error || "Failed to link device");
  }

  await setSyncCode(code.toUpperCase().trim());
  await setSyncEnabled(true);
  await syncNow();
}

async function pushData(syncCode: string, data: Record<string, string>): Promise<void> {
  const deviceId = await getDeviceId();
  const baseUrl = getApiUrl();
  const url = new URL("/api/sync/push", baseUrl);

  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ syncCode, data, deviceId }),
  });

  if (!res.ok) throw new Error("Push failed");
  await AsyncStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
}

export async function syncNow(): Promise<void> {
  const syncCode = await getSyncCode();
  if (!syncCode) throw new Error("No sync code found");

  const enabled = await isSyncEnabled();
  if (!enabled) throw new Error("Sync is not enabled");

  const deviceId = await getDeviceId();
  const baseUrl = getApiUrl();
  const pullUrl = new URL("/api/sync/pull", baseUrl);
  pullUrl.searchParams.set("syncCode", syncCode);
  pullUrl.searchParams.set("deviceId", deviceId);

  const res = await fetch(pullUrl.toString());
  if (!res.ok) throw new Error("Failed to pull sync data");

  const { data: remoteData } = await res.json();
  if (!remoteData) return;

  const localData = await gatherLocalData();
  const merged = mergeData(localData, remoteData);

  await applyRemoteData(merged);
  await pushData(syncCode, merged);
}

export async function disableSync(): Promise<void> {
  const deviceId = await getDeviceId();
  const baseUrl = getApiUrl();
  const url = new URL("/api/sync/disable", baseUrl);

  try {
    await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId }),
    });
  } catch {}

  await clearSyncCode();
}

export async function getLinkedDevices(): Promise<Array<{ deviceId: string; deviceName: string | null; linkedAt: string }>> {
  const syncCode = await getSyncCode();
  if (!syncCode) return [];

  const baseUrl = getApiUrl();
  const url = new URL("/api/sync/devices", baseUrl);
  url.searchParams.set("syncCode", syncCode);

  try {
    const res = await fetch(url.toString());
    if (!res.ok) return [];
    const { devices } = await res.json();
    return devices || [];
  } catch {
    return [];
  }
}
