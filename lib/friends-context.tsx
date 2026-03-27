import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { AppState } from "react-native";
import { getDeviceId } from "./device-identity";
import { getApiUrl } from "./query-client";

interface FriendsContextType {
  unreadCount: number;
  refreshUnread: () => void;
}

const FriendsContext = createContext<FriendsContextType>({
  unreadCount: 0,
  refreshUnread: () => {},
});

export function FriendsProvider({ children }: { children: React.ReactNode }) {
  const [unreadCount, setUnreadCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshUnread = useCallback(async () => {
    try {
      const deviceId = await getDeviceId();
      const apiUrl = getApiUrl();
      const url = new URL(`/api/friends/notifications/unread-count?deviceId=${encodeURIComponent(deviceId)}`, apiUrl);
      const res = await fetch(url.toString());
      if (res.ok) {
        const data = await res.json();
        setUnreadCount(data.count ?? 0);
      }
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    refreshUnread();

    intervalRef.current = setInterval(refreshUnread, 30000);

    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") refreshUnread();
    });

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      sub.remove();
    };
  }, [refreshUnread]);

  return (
    <FriendsContext.Provider value={{ unreadCount, refreshUnread }}>
      {children}
    </FriendsContext.Provider>
  );
}

export function useFriendsContext() {
  return useContext(FriendsContext);
}
