import { useEffect } from "react";
import { trackEvent } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";

/** Track title_opened once when a detail screen mounts */
export function useTrackTitleView(
  titleId: string | number | undefined,
  titleName: string | undefined,
  mediaType: string | undefined,
  sourceContext = "unknown"
): void {
  useEffect(() => {
    if (!titleId) return;
    trackEvent(EVENTS.TITLE_OPENED, {
      title_id: titleId,
      title_name: titleName,
      media_type: mediaType as "movie" | "tv",
      source_context: sourceContext,
    });
  }, [titleId]);
}

/** Track provider_options_viewed once when providers first become available */
export function useTrackProvidersViewed(
  titleId: string | number | undefined,
  titleName: string | undefined,
  mediaType: string | undefined,
  hasProviders: boolean
): void {
  useEffect(() => {
    if (!titleId || !hasProviders) return;
    trackEvent(EVENTS.PROVIDER_OPTIONS_VIEWED, {
      title_id: titleId,
      title_name: titleName,
      media_type: mediaType as "movie" | "tv",
    });
  }, [titleId, hasProviders]);
}
