/** All fields are auto-attached by trackEvent(); callers only provide EventPayload */
export interface AnalyticsEvent {
  event_name: string;
  timestamp: string;
  session_id: string;
  anonymous_id: string;
  screen_name?: string;
  previous_screen?: string;
  title_id?: string | number;
  title_name?: string;
  media_type?: "movie" | "tv";
  provider_id?: number;
  provider_name?: string;
  provider_type?: "subscription" | "rent" | "buy" | "free" | "ads";
  search_query?: string;
  normalized_search_query?: string;
  result_count?: number;
  result_rank?: number;
  tap_position?: number;
  time_since_search_start_ms?: number;
  platform: string;
  app_version: string;
  device_type?: string;
  source_context?: string;
  [key: string]: unknown;
}

export type EventPayload = Partial<
  Omit<AnalyticsEvent, "event_name" | "timestamp" | "session_id" | "anonymous_id" | "platform" | "app_version">
>;
