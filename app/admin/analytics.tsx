import { useState, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Colors from "@/constants/colors";
import { apiRequest, getApiUrl } from "@/lib/query-client";

const TOKEN_KEY = "@sw/admin_token";
const webTopInset = Platform.OS === "web" ? 67 : 0;

interface DashboardData {
  today: {
    searches: number;
    noResults: number;
    titleOpens: number;
    providerTaps: number;
    outbound: number;
    pctSearchToTitle: string;
    pctTitleToProvider: string;
    pctOutboundConversion: string;
  };
  avgTimeToOutboundMs: number | null;
  topQueries: { key: string; count: number }[];
  topNoResult: { key: string; count: number }[];
  topTitles: { key: string; count: number; media_type?: string }[];
  topProviders: { key: string; count: number; provider_type?: string }[];
  funnel: { step: string; event: string; count: number }[];
  recentEvents: any[];
  allTime: { totalEvents: number; uniqueSessions: number; uniqueDevices: number };
}

async function fetchDashboard(token: string): Promise<DashboardData> {
  const base = getApiUrl().replace(/\/$/, "");
  const url = new URL("/api/analytics/dashboard", base).href;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error("Unauthorized");
  return r.json();
}

async function login(password: string): Promise<string> {
  const res = await apiRequest("POST", "/api/admin/login", { password });
  const body = await res.json();
  if (!body.token) throw new Error("No token returned");
  return body.token;
}

function StatCard({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <View style={s.card}>
      <Text style={s.cardValue}>{value}</Text>
      <Text style={s.cardLabel}>{label}</Text>
      {sub ? <Text style={s.cardSub}>{sub}</Text> : null}
    </View>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <Text style={s.sectionTitle}>{children}</Text>;
}

function FunnelBar({ step, count, max }: { step: string; count: number; max: number }) {
  const pct = max > 0 ? count / max : 0;
  return (
    <View style={s.funnelRow}>
      <Text style={s.funnelLabel} numberOfLines={1}>{step}</Text>
      <View style={s.funnelBarWrap}>
        <View style={[s.funnelBarFill, { flex: pct }]} />
        <View style={{ flex: 1 - pct }} />
      </View>
      <Text style={s.funnelCount}>{count}</Text>
    </View>
  );
}

function TopList({ items, emptyText }: { items: { key: string; count: number; [k: string]: any }[]; emptyText: string }) {
  if (!items || items.length === 0) return <Text style={s.empty}>{emptyText}</Text>;
  return (
    <View>
      {items.map((item, i) => (
        <View key={item.key + i} style={s.listRow}>
          <Text style={s.listRank}>{i + 1}</Text>
          <Text style={s.listKey} numberOfLines={1}>{item.key}</Text>
          <Text style={s.listCount}>{item.count}</Text>
        </View>
      ))}
    </View>
  );
}

function RecentEventsTable({ events }: { events: any[] }) {
  const [filterName, setFilterName] = useState("");
  const filtered = filterName
    ? events.filter((e) => e.event_name?.includes(filterName))
    : events;
  return (
    <View>
      <TextInput
        style={s.filterInput}
        placeholder="Filter by event name..."
        placeholderTextColor={Colors.dark.textMuted}
        value={filterName}
        onChangeText={setFilterName}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {filtered.slice(0, 30).map((e, i) => (
        <View key={i} style={s.eventRow}>
          <Text style={s.eventName}>{e.event_name}</Text>
          <View style={s.eventMeta}>
            {e.title_name ? <Text style={s.eventMuted} numberOfLines={1}>{e.title_name}</Text> : null}
            {e.search_query ? <Text style={s.eventMuted} numberOfLines={1}>"{e.search_query}"</Text> : null}
            {e.provider_name ? <Text style={s.eventMuted} numberOfLines={1}>{e.provider_name}</Text> : null}
            <Text style={s.eventTime}>{e.timestamp ? new Date(e.timestamp).toLocaleTimeString() : ""}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function AnalyticsDashboard() {
  const insets = useSafeAreaInsets();
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [loginError, setLoginError] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, error, refetch } = useQuery<DashboardData>({
    queryKey: ["/api/analytics/dashboard", token],
    queryFn: () => fetchDashboard(token!),
    enabled: !!token,
    refetchInterval: 30000,
    retry: false,
  });

  const handleLogin = useCallback(async () => {
    if (!password) return;
    setLoginLoading(true);
    setLoginError("");
    try {
      const t = await login(password);
      setToken(t);
      AsyncStorage.setItem(TOKEN_KEY, t).catch(() => {});
    } catch (e: any) {
      setLoginError(e?.message ?? "Login failed");
    } finally {
      setLoginLoading(false);
    }
  }, [password]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  }, [refetch]);

  if (!token) {
    return (
      <View style={[s.container, s.center, { paddingTop: insets.top + webTopInset }]}>
        <Ionicons name="bar-chart-outline" size={48} color={Colors.dark.tint} style={{ marginBottom: 24 }} />
        <Text style={s.loginTitle}>Analytics Dashboard</Text>
        <TextInput
          style={s.loginInput}
          placeholder="Admin password"
          placeholderTextColor={Colors.dark.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          onSubmitEditing={handleLogin}
          returnKeyType="go"
        />
        {loginError ? <Text style={s.loginError}>{loginError}</Text> : null}
        <Pressable
          style={({ pressed }) => [s.loginBtn, { opacity: pressed ? 0.8 : 1 }]}
          onPress={handleLogin}
          disabled={loginLoading}
        >
          {loginLoading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={s.loginBtnText}>Sign In</Text>
          )}
        </Pressable>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View style={[s.container, s.center]}>
        <ActivityIndicator size="large" color={Colors.dark.tint} />
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={[s.container, s.center]}>
        <Text style={s.errorText}>Failed to load dashboard</Text>
        <Pressable onPress={() => setToken(null)} style={s.retryBtn}>
          <Text style={s.retryText}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  const { today, funnel, topQueries, topNoResult, topTitles, topProviders, recentEvents, allTime, avgTimeToOutboundMs } = data;
  const funnelMax = funnel[0]?.count ?? 1;

  return (
    <ScrollView
      style={s.container}
      contentContainerStyle={{ paddingBottom: insets.bottom + 40, paddingTop: insets.top + webTopInset }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={Colors.dark.tint} />}
    >
      <View style={s.header}>
        <Pressable onPress={() => router.canGoBack() ? router.back() : router.replace("/")} hitSlop={12}>
          <Ionicons name="arrow-back" size={22} color={Colors.dark.text} />
        </Pressable>
        <Text style={s.headerTitle}>Analytics</Text>
        <Pressable onPress={() => setToken(null)} hitSlop={12}>
          <Ionicons name="log-out-outline" size={20} color={Colors.dark.textMuted} />
        </Pressable>
      </View>

      <View style={s.dateRow}>
        <Text style={s.dateLabel}>Today · {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</Text>
        <Text style={s.allTimeLabel}>All time: {allTime.totalEvents.toLocaleString()} events · {allTime.uniqueDevices} devices</Text>
      </View>

      <View style={s.grid}>
        <StatCard label="Searches" value={today.searches} />
        <StatCard label="No Results" value={today.noResults} />
        <StatCard label="Title Opens" value={today.titleOpens} />
        <StatCard label="Provider Taps" value={today.providerTaps} />
        <StatCard label="Search → Title" value={`${today.pctSearchToTitle}%`} />
        <StatCard label="Title → Provider" value={`${today.pctTitleToProvider}%`} />
        <StatCard label="Outbound Conv." value={`${today.pctOutboundConversion}%`} />
        <StatCard
          label="Avg Search→Watch"
          value={avgTimeToOutboundMs != null ? `${(avgTimeToOutboundMs / 1000).toFixed(1)}s` : "—"}
        />
      </View>

      <View style={s.section}>
        <SectionTitle>Conversion Funnel — Today</SectionTitle>
        {funnel.map((f) => (
          <FunnelBar key={f.event} step={f.step} count={f.count} max={funnelMax} />
        ))}
      </View>

      <View style={s.section}>
        <SectionTitle>Top Search Queries</SectionTitle>
        <TopList items={topQueries} emptyText="No search data yet" />
      </View>

      <View style={s.section}>
        <SectionTitle>No-Result Searches</SectionTitle>
        <TopList items={topNoResult} emptyText="No zero-result queries" />
      </View>

      <View style={s.section}>
        <SectionTitle>Top Titles Opened</SectionTitle>
        <TopList items={topTitles} emptyText="No title opens yet" />
      </View>

      <View style={s.section}>
        <SectionTitle>Top Providers Tapped</SectionTitle>
        <TopList items={topProviders} emptyText="No provider taps yet" />
      </View>

      <View style={s.section}>
        <SectionTitle>Recent Events</SectionTitle>
        <RecentEventsTable events={recentEvents} />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.dark.background },
  center: { justifyContent: "center", alignItems: "center", flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  headerTitle: {
    flex: 1,
    color: Colors.dark.text,
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  dateRow: { paddingHorizontal: 16, marginBottom: 12 },
  dateLabel: { color: Colors.dark.textSecondary, fontSize: 13, fontFamily: "Inter_500Medium" },
  allTimeLabel: { color: Colors.dark.textMuted, fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 12,
    gap: 8,
    marginBottom: 8,
  },
  card: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 12,
    padding: 14,
    width: "47%",
    flexGrow: 1,
    minWidth: 140,
  },
  cardValue: { color: Colors.dark.text, fontSize: 26, fontFamily: "Inter_700Bold" },
  cardLabel: { color: Colors.dark.textMuted, fontSize: 11, fontFamily: "Inter_500Medium", marginTop: 4 },
  cardSub: { color: Colors.dark.textMuted, fontSize: 10, fontFamily: "Inter_400Regular", marginTop: 2 },
  section: { paddingHorizontal: 16, marginTop: 24 },
  sectionTitle: {
    color: Colors.dark.textSecondary,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 12,
  },
  funnelRow: { flexDirection: "row", alignItems: "center", marginBottom: 8, gap: 8 },
  funnelLabel: { color: Colors.dark.textSecondary, fontSize: 11, fontFamily: "Inter_400Regular", width: 110 },
  funnelBarWrap: { flex: 1, height: 10, borderRadius: 5, backgroundColor: Colors.dark.surface, flexDirection: "row", overflow: "hidden" },
  funnelBarFill: { backgroundColor: Colors.dark.tint, borderRadius: 5 },
  funnelCount: { color: Colors.dark.text, fontSize: 12, fontFamily: "Inter_600SemiBold", width: 36, textAlign: "right" },
  listRow: { flexDirection: "row", alignItems: "center", paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.dark.border },
  listRank: { color: Colors.dark.textMuted, fontSize: 12, fontFamily: "Inter_400Regular", width: 22 },
  listKey: { flex: 1, color: Colors.dark.text, fontSize: 13, fontFamily: "Inter_400Regular" },
  listCount: { color: Colors.dark.tint, fontSize: 13, fontFamily: "Inter_600SemiBold" },
  empty: { color: Colors.dark.textMuted, fontSize: 13, fontStyle: "italic", paddingVertical: 8 },
  filterInput: {
    backgroundColor: Colors.dark.surface,
    borderRadius: 8,
    padding: 10,
    color: Colors.dark.text,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    marginBottom: 10,
  },
  eventRow: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: Colors.dark.border },
  eventName: { color: Colors.dark.tint, fontSize: 12, fontFamily: "Inter_600SemiBold" },
  eventMeta: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  eventMuted: { color: Colors.dark.textMuted, fontSize: 11, fontFamily: "Inter_400Regular" },
  eventTime: { color: Colors.dark.textMuted, fontSize: 10, fontFamily: "Inter_400Regular" },
  loginTitle: { color: Colors.dark.text, fontSize: 22, fontFamily: "Inter_700Bold", marginBottom: 32 },
  loginInput: {
    width: "80%",
    backgroundColor: Colors.dark.surface,
    borderRadius: 10,
    padding: 14,
    color: Colors.dark.text,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    marginBottom: 12,
  },
  loginError: { color: Colors.dark.accentRed, fontSize: 13, fontFamily: "Inter_400Regular", marginBottom: 8 },
  loginBtn: {
    backgroundColor: Colors.dark.tint,
    borderRadius: 10,
    paddingHorizontal: 40,
    paddingVertical: 14,
    width: "80%",
    alignItems: "center",
    marginTop: 8,
  },
  loginBtnText: { color: "#fff", fontSize: 15, fontFamily: "Inter_600SemiBold" },
  errorText: { color: Colors.dark.textMuted, fontSize: 16, marginBottom: 16 },
  retryBtn: { padding: 12 },
  retryText: { color: Colors.dark.tint, fontSize: 14, fontFamily: "Inter_500Medium" },
});
