import AsyncStorage from "@react-native-async-storage/async-storage";

const SESSION_KEY = "@sw/analytics_session";
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

interface SessionData {
  id: string;
  startedAt: number;
  lastActiveAt: number;
}

let _session: SessionData | null = null;

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

export async function getSessionId(): Promise<string> {
  const now = Date.now();

  if (_session && now - _session.lastActiveAt < SESSION_TIMEOUT_MS) {
    _session.lastActiveAt = now;
    return _session.id;
  }

  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (raw) {
      const data: SessionData = JSON.parse(raw);
      if (now - data.lastActiveAt < SESSION_TIMEOUT_MS) {
        _session = { ...data, lastActiveAt: now };
        AsyncStorage.setItem(SESSION_KEY, JSON.stringify(_session)).catch(() => {});
        return _session.id;
      }
    }
  } catch {}

  _session = { id: newId(), startedAt: now, lastActiveAt: now };
  AsyncStorage.setItem(SESSION_KEY, JSON.stringify(_session)).catch(() => {});
  return _session.id;
}
