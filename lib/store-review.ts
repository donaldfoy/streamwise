import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as StoreReview from "expo-store-review";

const INSTALL_DATE_KEY = "streamwise_install_date";
const REVIEW_REQUESTED_KEY = "streamwise_review_requested";
const HOURS_BEFORE_PROMPT = 48;

export async function recordInstallDate(): Promise<void> {
  const existing = await AsyncStorage.getItem(INSTALL_DATE_KEY);
  if (!existing) {
    await AsyncStorage.setItem(INSTALL_DATE_KEY, Date.now().toString());
  }
}

export async function maybeRequestReview(): Promise<void> {
  if (Platform.OS === "web") return;

  const alreadyRequested = await AsyncStorage.getItem(REVIEW_REQUESTED_KEY);
  if (alreadyRequested) return;

  const installDateStr = await AsyncStorage.getItem(INSTALL_DATE_KEY);
  if (!installDateStr) return;

  const installDate = parseInt(installDateStr, 10);
  const elapsed = Date.now() - installDate;
  const hoursElapsed = elapsed / (1000 * 60 * 60);

  if (hoursElapsed < HOURS_BEFORE_PROMPT) return;

  const isAvailable = await StoreReview.isAvailableAsync();
  if (!isAvailable) return;

  await StoreReview.requestReview();
  await AsyncStorage.setItem(REVIEW_REQUESTED_KEY, Date.now().toString());
}
