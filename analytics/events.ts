export const EVENTS = {
  SEARCH_STARTED:           "search_started",
  SEARCH_RESULTS_LOADED:    "search_results_loaded",
  SEARCH_RESULT_TAPPED:     "search_result_tapped",
  SEARCH_NO_RESULTS:        "search_no_results",
  SEARCH_REFINED:           "search_refined",

  TITLE_OPENED:             "title_opened",
  PROVIDER_OPTIONS_VIEWED:  "provider_options_viewed",
  PROVIDER_OPTION_TAPPED:   "provider_option_tapped",
  OUTBOUND_WATCH_TAPPED:    "outbound_watch_tapped",
  OUTBOUND_RENT_TAPPED:     "outbound_rent_tapped",
  OUTBOUND_BUY_TAPPED:      "outbound_buy_tapped",

  BACK_NAVIGATION_USED:     "back_navigation_used",
  SCREEN_VIEWED:            "screen_viewed",

  FAVORITE_ADDED:           "favorite_added",
  FAVORITE_REMOVED:         "favorite_removed",
  WATCHLIST_ADDED:          "watchlist_added",
  WATCHLIST_REMOVED:        "watchlist_removed",

  APP_OPENED:               "app_opened",
  HOME_SECTION_VIEWED:      "home_section_viewed",
  RECOMMENDATION_TAPPED:    "recommendation_tapped",
} as const;

export type EventName = typeof EVENTS[keyof typeof EVENTS];
