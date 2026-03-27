import { useEffect } from "react";
import { usePathname } from "expo-router";
import { trackEvent, setCurrentScreen } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";

/** Auto-tracks screen_viewed on every route change. Call once in the root layout. */
export function useScreenTracking(): void {
  const pathname = usePathname();

  useEffect(() => {
    setCurrentScreen(pathname);
    trackEvent(EVENTS.SCREEN_VIEWED, { screen_name: pathname });
  }, [pathname]);
}
