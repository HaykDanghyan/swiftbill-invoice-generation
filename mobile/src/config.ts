import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";

const API_URL_KEY = "swiftbill.apiUrl";
export const DEFAULT_API_PORT = 3500;

/** Metro / Expo Go host — your computer's LAN IP on a physical device. */
export function devMachineHost(): string | null {
  const candidates = [
    Constants.expoConfig?.hostUri,
    (Constants as any).expoGoConfig?.debuggerHost,
    (Constants as any).manifest2?.extra?.expoGo?.debuggerHost,
    (Constants as any).manifest?.debuggerHost,
    Constants.linkingUri,
  ];

  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    // hostUri / linkingUri may look like "192.168.1.5:8081" or "exp://192.168.1.5:8081"
    const cleaned = raw.replace(/^exp:\/\//, "").replace(/^https?:\/\//, "");
    const host = cleaned.split(":")[0]?.split("/")[0];
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return host;
    }
  }
  return null;
}

export function isLocalhostUrl(url: string) {
  return /localhost|127\.0\.0\.1/.test(url);
}

/** Pick the best API base URL for this device. */
export function resolveApiUrl(stored: string | null): string {
  const port = DEFAULT_API_PORT;
  const trimmed = stored?.trim().replace(/\/+$/, "") || "";
  const devHost = devMachineHost();

  if (Platform.OS === "web") {
    return trimmed || `http://localhost:${port}`;
  }

  // Real device: localhost in storage never works — use Metro LAN IP.
  if (trimmed && !isLocalhostUrl(trimmed)) {
    return trimmed;
  }

  if (devHost) {
    return `http://${devHost}:${port}`;
  }

  if (Platform.OS === "android") {
    return `http://10.0.2.2:${port}`;
  }

  return `http://localhost:${port}`;
}

let cachedApiUrl: string | null = null;

export async function getApiUrl(): Promise<string> {
  const stored = await AsyncStorage.getItem(API_URL_KEY);
  const resolved = resolveApiUrl(stored);
  cachedApiUrl = resolved;
  return resolved;
}

export async function setApiUrl(url: string): Promise<void> {
  const clean = url.trim().replace(/\/+$/, "");
  cachedApiUrl = clean;
  await AsyncStorage.setItem(API_URL_KEY, clean);
}

export function resetApiUrlCache() {
  cachedApiUrl = null;
}
