import { Platform } from "react-native";

export async function setStringAsync(text: string): Promise<void> {
  if (Platform.OS === "web") {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
    }
  }
}
