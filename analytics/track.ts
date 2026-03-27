import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { getSessionId } from "./session";
import type { AnalyticsEvent, EventPayload } from "./types";
import type { EventName } from "./events";

const ANALYTICS_ENABLED = true;
const DEV_LOGGING = __DEV__;
const BATCH_SIZE = 20;
const FLUSH_INTERVAL_MS = 8000;
const MAX_QUEUE = 500;
const ANON_ID_KEY = "@sw/analytics_anon_id";

let _anonId: string | null = null;
let _queue: AnalyticsEvent[] = [];
let _flushTimer: ReturnType<typeof setInterval> | null = null;
let _currentScreen = "launch";
let _previousScreen = "launch";
let _searchStartTime: number | null = null;

function buildApiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}`;
  return Platform.OS === "web" ? "" : "http://localhost:5000";
}

async function getAnonId(): Promise<string> {
  if (_anonId) return _anonId;
  try {
    const stored = await AsyncStorage.getItem(ANON_ID_KEY);
    if (stored) { _anonId = stored; return stored; }
  } catch {}
  const id = "anon_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  _anonId = id;
  AsyncStorage.setItem(ANON_ID_KEY, id).catch(() => {});
  return id;
}

async function flush(): Promise<void> {
  if (_queue.length === 0) return;
  const batch = _queue.splice(0, Math.min(_queue.length, 100));
  try {
    const base = buildApiBase();
    const res = await fetch(`${base}/api/analytics/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: batch }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch {
    _queue = [...batch, ..._queue].slice(0, MAX_QUEUE);
  }
}

export function initAnalytics(): void {
  if (!ANALYTICS_ENABLED || _flushTimer) return;
  _flushTimer = setInterval(() => { flush().catch(() => {}); }, FLUSH_INTERVAL_MS);
}

export function setCurrentScreen(screen: string): void {
  if (screen !== _currentScreen) {
    _previousScreen = _currentScreen;
    _currentScreen = screen;
  }
}

export function getCurrentScreen(): { current: string; previous: string } {
  return { current: _currentScreen, previous: _previousScreen };
}

export function setSearchStartTime(t: number | null): void {
  _searchStartTime = t;
}

export function getSearchStartTime(): number | null {
  return _searchStartTime;
}

export async function trackEvent(name: EventName, payload: EventPayload = {}): Promise<void> {
  if (!ANALYTICS_ENABLED) return;
  try {
    const [sessionId, anonId] = await Promise.all([getSessionId(), getAnonId()]);
    const event: AnalyticsEvent = {
      event_name: name,
      timestamp: new Date().toISOString(),
      session_id: sessionId,
      anonymous_id: anonId,
      screen_name: _currentScreen,
      previous_screen: _previousScreen,
      platform: Platform.OS,
      app_version: Constants.expoConfig?.version ?? "unknown",
      device_type: Platform.OS === "web" ? "web" : Platform.OS,
      ...payload,
    };

    if (DEV_LOGGING) {
      console.log(`[Analytics] ${name}`, JSON.stringify(event, null, 2));
    }

    _queue = [..._queue, event].slice(-MAX_QUEUE);
    if (_queue.length >= BATCH_SIZE) {
      flush().catch(() => {});
    }
  } catch {}
}
