import { trackEvent, getSearchStartTime } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";

type ProviderType = "stream" | "rent" | "buy" | "ads" | "free";

interface TrackProviderTapOptions {
  providerId: number;
  providerName: string;
  providerType: ProviderType;
  titleId?: string | number;
  titleName?: string;
  mediaType?: string;
}

const PROVIDER_TYPE_MAP: Record<ProviderType, "subscription" | "rent" | "buy" | "free" | "ads"> = {
  stream: "subscription",
  rent: "rent",
  buy: "buy",
  ads: "ads",
  free: "free",
};

const OUTBOUND_EVENT_MAP: Record<ProviderType, string> = {
  stream: EVENTS.OUTBOUND_WATCH_TAPPED,
  rent: EVENTS.OUTBOUND_RENT_TAPPED,
  buy: EVENTS.OUTBOUND_BUY_TAPPED,
  ads: EVENTS.OUTBOUND_WATCH_TAPPED,
  free: EVENTS.OUTBOUND_WATCH_TAPPED,
};

export function useTrackProviderTap() {
  const trackProviderTap = ({
    providerId,
    providerName,
    providerType,
    titleId,
    titleName,
    mediaType,
  }: TrackProviderTapOptions): void => {
    const searchStart = getSearchStartTime();
    const shared = {
      provider_id: providerId,
      provider_name: providerName,
      provider_type: PROVIDER_TYPE_MAP[providerType],
      title_id: titleId,
      title_name: titleName,
      media_type: mediaType as "movie" | "tv",
      time_since_search_start_ms: searchStart ? Date.now() - searchStart : undefined,
    };

    trackEvent(EVENTS.PROVIDER_OPTION_TAPPED, shared);
    trackEvent(OUTBOUND_EVENT_MAP[providerType] as any, shared);
  };

  return { trackProviderTap };
}
