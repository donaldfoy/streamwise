import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";

const DEVICE_ID_KEY = "streamwise_device_id";
const DISPLAY_NAME_KEY = "streamwise_display_name";

let cachedDeviceId: string | null = null;
let cachedDisplayName: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    // Use cryptographically strong UUID — not guessable, globally unique.
    id = Crypto.randomUUID();
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }
  cachedDeviceId = id;
  return id;
}

export async function getDisplayName(): Promise<string | null> {
  if (cachedDisplayName) return cachedDisplayName;
  const name = await AsyncStorage.getItem(DISPLAY_NAME_KEY);
  cachedDisplayName = name;
  return name;
}

export async function setDisplayName(name: string): Promise<void> {
  await AsyncStorage.setItem(DISPLAY_NAME_KEY, name);
  cachedDisplayName = name;
}
