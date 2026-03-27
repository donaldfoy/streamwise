import { Router } from "express";
import type { Request, Response } from "express";
import { requireAdmin } from "./admin";

const router = Router();

interface StoredEvent {
  event_name: string;
  timestamp: string;
  session_id: string;
  anonymous_id: string;
  screen_name?: string;
  previous_screen?: string;
  title_id?: string | number;
  title_name?: string;
  media_type?: string;
  provider_id?: number;
  provider_name?: string;
  provider_type?: string;
  search_query?: string;
  normalized_search_query?: string;
  result_count?: number;
  result_rank?: number;
  tap_position?: number;
  time_since_search_start_ms?: number;
  platform?: string;
  app_version?: string;
  device_type?: string;
  source_context?: string;
  received_at?: string;
  [key: string]: unknown;
}

const events: StoredEvent[] = [];
const MAX_EVENTS = 15000;

router.post("/api/analytics/events", (req: Request, res: Response) => {
  try {
    const { events: batch } = req.body as { events: StoredEvent[] };
    if (!Array.isArray(batch)) {
      return res.status(400).json({ error: "Expected { events: [] }" });
    }
    const received_at = new Date().toISOString();
    const sanitized = batch.slice(0, 200).map((e) => ({ ...e, received_at }));
    events.push(...sanitized);
    if (events.length > MAX_EVENTS) {
      events.splice(0, events.length - MAX_EVENTS);
    }
    return res.json({ ok: true, stored: sanitized.length });
  } catch {
    return res.status(500).json({ error: "Failed to store events" });
  }
});

router.get("/api/analytics/dashboard", requireAdmin, (_req: Request, res: Response) => {
  try {
    const todayStr = new Date().toISOString().split("T")[0];
    const todayEvents = events.filter((e) => (e.timestamp ?? "").startsWith(todayStr));

    const count = (name: string, evts = todayEvents) =>
      evts.filter((e) => e.event_name === name).length;

    const searches    = count("search_started");
    const noResults   = count("search_no_results");
    const titleOpens  = count("title_opened");
    const providerTaps = count("provider_option_tapped");
    const outbound    = count("outbound_watch_tapped") + count("outbound_rent_tapped") + count("outbound_buy_tapped");

    const pct = (num: number, den: number) =>
      den > 0 ? ((num / den) * 100).toFixed(1) : "0";

    const topBy = <T extends StoredEvent>(
      evts: T[],
      nameFilter: string,
      keyFn: (e: T) => string | undefined,
      extra?: (e: T) => Record<string, unknown>
    ) => {
      const counts: Record<string, { count: number; [k: string]: unknown }> = {};
      evts
        .filter((e) => e.event_name === nameFilter && keyFn(e))
        .forEach((e) => {
          const k = keyFn(e)!;
          if (!counts[k]) counts[k] = { count: 0, ...(extra ? extra(e) : {}) };
          counts[k].count++;
        });
      return Object.entries(counts)
        .sort((a, b) => (b[1].count as number) - (a[1].count as number))
        .slice(0, 10)
        .map(([key, d]) => ({ key, ...d }));
    };

    const topQueries = topBy(todayEvents, "search_results_loaded", (e) => e.normalized_search_query as string);
    const topNoResult = topBy(todayEvents, "search_no_results", (e) => e.normalized_search_query as string);
    const topTitles = topBy(todayEvents, "title_opened", (e) => e.title_name as string, (e) => ({ title_id: e.title_id, media_type: e.media_type }));
    const topProviders = topBy(todayEvents, "provider_option_tapped", (e) => e.provider_name as string, (e) => ({ provider_type: e.provider_type }));

    const outboundWithTime = todayEvents.filter(
      (e) =>
        ["outbound_watch_tapped", "outbound_rent_tapped", "outbound_buy_tapped"].includes(e.event_name) &&
        typeof e.time_since_search_start_ms === "number"
    );
    const avgTimeMs =
      outboundWithTime.length > 0
        ? Math.round(
            outboundWithTime.reduce((s, e) => s + (e.time_since_search_start_ms as number), 0) /
              outboundWithTime.length
          )
        : null;

    const funnelSteps = [
      "search_started",
      "search_results_loaded",
      "search_result_tapped",
      "title_opened",
      "provider_options_viewed",
      "provider_option_tapped",
      "outbound_watch_tapped",
    ] as const;
    const funnelLabels: Record<string, string> = {
      search_started:           "Search Started",
      search_results_loaded:    "Results Loaded",
      search_result_tapped:     "Result Tapped",
      title_opened:             "Title Opened",
      provider_options_viewed:  "Providers Viewed",
      provider_option_tapped:   "Provider Tapped",
      outbound_watch_tapped:    "Outbound Tap",
    };
    const funnelCounts = funnelSteps.map((step) => ({
      step: funnelLabels[step],
      event: step,
      count: count(step),
    }));

    return res.json({
      today: {
        searches,
        noResults,
        titleOpens,
        providerTaps,
        outbound,
        pctSearchToTitle: pct(titleOpens, searches),
        pctTitleToProvider: pct(providerTaps, titleOpens),
        pctOutboundConversion: pct(outbound, searches),
      },
      avgTimeToOutboundMs: avgTimeMs,
      topQueries,
      topNoResult,
      topTitles,
      topProviders,
      funnel: funnelCounts,
      recentEvents: [...events].reverse().slice(0, 100),
      allTime: {
        totalEvents: events.length,
        uniqueSessions: new Set(events.map((e) => e.session_id)).size,
        uniqueDevices: new Set(events.map((e) => e.anonymous_id)).size,
      },
    });
  } catch {
    return res.status(500).json({ error: "Failed to compute dashboard" });
  }
});

export default router;
