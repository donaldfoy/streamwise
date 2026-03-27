import { useEffect, useRef } from "react";
import { trackEvent, setSearchStartTime } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";
import type { TMDBItem } from "@/lib/types";

interface UseTrackSearchOptions {
  query: string;
  debouncedQuery: string;
  results: TMDBItem[];
  isLoading: boolean;
}

export function useTrackSearch({ query, debouncedQuery, results, isLoading }: UseTrackSearchOptions) {
  const hasTrackedStart = useRef(false);
  const lastDebouncedQuery = useRef("");
  const localSearchStart = useRef<number | null>(null);

  useEffect(() => {
    if (query.length > 0 && !hasTrackedStart.current) {
      hasTrackedStart.current = true;
      const t = Date.now();
      localSearchStart.current = t;
      setSearchStartTime(t);
      trackEvent(EVENTS.SEARCH_STARTED, {
        search_query: query,
        normalized_search_query: query.toLowerCase().trim(),
        source_context: "search",
      });
    }
    if (query.length === 0) {
      hasTrackedStart.current = false;
      localSearchStart.current = null;
      setSearchStartTime(null);
    }
  }, [query]);

  useEffect(() => {
    const prev = lastDebouncedQuery.current;
    if (
      debouncedQuery.length > 1 &&
      prev.length > 1 &&
      debouncedQuery !== prev
    ) {
      trackEvent(EVENTS.SEARCH_REFINED, {
        search_query: debouncedQuery,
        normalized_search_query: debouncedQuery.toLowerCase().trim(),
        source_context: "search",
      });
    }
    lastDebouncedQuery.current = debouncedQuery;
  }, [debouncedQuery]);

  useEffect(() => {
    if (isLoading || debouncedQuery.length <= 1) return;
    const ms = localSearchStart.current ? Date.now() - localSearchStart.current : undefined;
    const base = {
      search_query: debouncedQuery,
      normalized_search_query: debouncedQuery.toLowerCase().trim(),
      result_count: results.length,
      time_since_search_start_ms: ms,
      source_context: "search",
    };
    if (results.length === 0) {
      trackEvent(EVENTS.SEARCH_NO_RESULTS, base);
    } else {
      trackEvent(EVENTS.SEARCH_RESULTS_LOADED, base);
    }
  }, [isLoading, debouncedQuery, results.length]);

  const trackResultTap = (item: TMDBItem, rank: number) => {
    trackEvent(EVENTS.SEARCH_RESULT_TAPPED, {
      title_id: item.id,
      title_name: item.title ?? item.name,
      media_type: item.media_type as "movie" | "tv",
      result_rank: rank,
      tap_position: rank,
      search_query: debouncedQuery,
      normalized_search_query: debouncedQuery.toLowerCase().trim(),
      result_count: results.length,
      time_since_search_start_ms: localSearchStart.current
        ? Date.now() - localSearchStart.current
        : undefined,
      source_context: "search",
    });
  };

  return { trackResultTap };
}
