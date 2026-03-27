import { StyleSheet, View, Text, Pressable, Linking, Platform, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { WatchProvider } from "@/lib/types";
import Colors from "@/constants/colors";
import { trackEvent } from "@/analytics/track";
import { EVENTS } from "@/analytics/events";

interface ProviderDeepLink {
  scheme: string | null;
  universal: string;
}

function getProviderDeepLinks(
  providerId: number,
  title: string,
  mediaType: string,
): ProviderDeepLink | null {
  const encoded = encodeURIComponent(title);

  const ytSearch = `https://www.youtube.com/results?search_query=${encoded}+${mediaType === "movie" ? "full+movie" : "series"}`;
  const ytScheme = `youtube://www.youtube.com/results?search_query=${encoded}`;
  const amazonSearch = `https://www.amazon.com/s?i=instant-video&k=${encoded}`;
  const amazonScheme = `aiv://aiv/search?searchString=${encoded}`;
  const paramountSearch = `https://www.paramountplus.com/search/?q=${encoded}`;
  const paramountScheme = `paramountplus://search?q=${encoded}`;
  const maxSearch = `https://play.max.com/search?q=${encoded}`;
  const maxScheme = `max://search?q=${encoded}`;
  const peacockSearch = `https://www.peacocktv.com/search?q=${encoded}`;
  const peacockScheme = `peacock://search?query=${encoded}`;

  const links: Record<number, ProviderDeepLink> = {
    8: { scheme: `nflx://www.netflix.com/search?q=${encoded}`, universal: `https://www.netflix.com/search?q=${encoded}` },
    1796: { scheme: `nflx://www.netflix.com/search?q=${encoded}`, universal: `https://www.netflix.com/search?q=${encoded}` },
    9: { scheme: amazonScheme, universal: amazonSearch },
    10: { scheme: amazonScheme, universal: amazonSearch },
    119: { scheme: amazonScheme, universal: amazonSearch },
    15: { scheme: `hulu://search?query=${encoded}`, universal: `https://www.hulu.com/search?q=${encoded}` },
    337: { scheme: `disneyplus://search?q=${encoded}`, universal: `https://www.disneyplus.com/search/${encoded}` },
    350: { scheme: null, universal: `https://tv.apple.com/search?term=${encoded}` },
    2: { scheme: null, universal: `https://tv.apple.com/search?term=${encoded}` },
    384: { scheme: maxScheme, universal: maxSearch },
    1899: { scheme: maxScheme, universal: maxSearch },
    1825: { scheme: maxScheme, universal: maxSearch },
    386: { scheme: peacockScheme, universal: peacockSearch },
    387: { scheme: peacockScheme, universal: peacockSearch },
    531: { scheme: paramountScheme, universal: paramountSearch },
    1770: { scheme: paramountScheme, universal: paramountSearch },
    582: { scheme: paramountScheme, universal: paramountSearch },
    633: { scheme: paramountScheme, universal: paramountSearch },
    2616: { scheme: paramountScheme, universal: paramountSearch },
    2303: { scheme: paramountScheme, universal: paramountSearch },
    283: { scheme: `crunchyroll://search?q=${encoded}`, universal: `https://www.crunchyroll.com/search?q=${encoded}` },
    192: { scheme: ytScheme, universal: ytSearch },
    188: { scheme: ytScheme, universal: ytSearch },
    235: { scheme: ytScheme, universal: ytSearch },
    363: { scheme: `youtubetv://search?q=${encoded}`, universal: `https://tv.youtube.com/search?q=${encoded}` },
    2528: { scheme: `youtubetv://search?q=${encoded}`, universal: `https://tv.youtube.com/search?q=${encoded}` },
    73: { scheme: `tubitv://search/${encoded}`, universal: `https://tubitv.com/search/${encoded}` },
    215: { scheme: `tubitv://search/${encoded}`, universal: `https://tubitv.com/search/${encoded}` },
    3: { scheme: null, universal: `https://play.google.com/store/search?q=${encoded}&c=movies` },
    7: { scheme: null, universal: `https://www.vudu.com/content/movies/search?searchString=${encoded}` },
    300: { scheme: `pluto://search/${encoded}`, universal: `https://pluto.tv/search/details/${encoded}` },
    538: { scheme: `plex://search?query=${encoded}`, universal: `https://app.plex.tv/desktop/#!/search?query=${encoded}` },
    80: { scheme: null, universal: `https://www.amcplus.com/search?q=${encoded}` },
    528: { scheme: null, universal: `https://www.amcplus.com/search?q=${encoded}` },
    635: { scheme: null, universal: `https://www.amcplus.com/search?q=${encoded}` },
    11: { scheme: `mubi://search?query=${encoded}`, universal: `https://mubi.com/search?query=${encoded}` },
    257: { scheme: `fuboTV://search/${encoded}`, universal: `https://www.fubo.tv/search/${encoded}` },
    191: { scheme: null, universal: `https://www.kanopy.com/search?query=${encoded}` },
    212: { scheme: null, universal: `https://www.hoopladigital.com/search?q=${encoded}&scope=everything&type=direct` },
    486: { scheme: null, universal: `https://ondemand.spectrum.net/search/${encoded}` },
  };

  return links[providerId] || null;
}

interface ProviderBadgeProps {
  provider: WatchProvider;
  type: "stream" | "rent" | "buy" | "ads" | "free";
  tmdbLink?: string;
  contentTitle?: string;
  mediaType?: string;
  priceLabel?: string;
  titleId?: string | number;
}

const TYPE_LABELS: Record<string, string> = {
  stream: "Stream",
  rent: "Rent",
  buy: "Buy",
  ads: "Watch free",
  free: "Watch free",
};

export function ProviderBadge({ provider, type, tmdbLink, contentTitle, mediaType, priceLabel, titleId }: ProviderBadgeProps) {
  const handlePress = async () => {
    const providerTypeMap: Record<string, "subscription" | "rent" | "buy" | "free" | "ads"> = {
      stream: "subscription", rent: "rent", buy: "buy", ads: "ads", free: "free",
    };
    const outboundMap: Record<string, string> = {
      stream: EVENTS.OUTBOUND_WATCH_TAPPED, rent: EVENTS.OUTBOUND_RENT_TAPPED,
      buy: EVENTS.OUTBOUND_BUY_TAPPED, ads: EVENTS.OUTBOUND_WATCH_TAPPED, free: EVENTS.OUTBOUND_WATCH_TAPPED,
    };
    const shared = {
      provider_id: provider.provider_id,
      provider_name: provider.provider_name,
      provider_type: providerTypeMap[type],
      title_id: titleId,
      title_name: contentTitle,
      media_type: mediaType as "movie" | "tv",
    };
    trackEvent(EVENTS.PROVIDER_OPTION_TAPPED, shared);
    trackEvent(outboundMap[type] as any, shared);

    const deepLinks = contentTitle
      ? getProviderDeepLinks(provider.provider_id, contentTitle, mediaType || "movie")
      : null;

    if (Platform.OS !== "web" && deepLinks?.scheme) {
      try {
        const canOpen = await Linking.canOpenURL(deepLinks.scheme);
        if (canOpen) {
          await Linking.openURL(deepLinks.scheme);
          return;
        }
      } catch {}
    }

    if (deepLinks?.universal) {
      try {
        await Linking.openURL(deepLinks.universal);
        return;
      } catch {}
    }

    const providerName = provider.provider_name;
    const searchQuery = contentTitle ? encodeURIComponent(contentTitle) : "";
    const googleSearch = `https://www.google.com/search?q=${searchQuery}+watch+on+${encodeURIComponent(providerName)}`;
    try {
      await Linking.openURL(googleSearch);
    } catch {}
  };

  const isTransactional = type === "rent" || type === "buy";

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [
        styles.container,
        isTransactional && styles.containerTransactional,
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Image
        source={{ uri: `https://image.tmdb.org/t/p/w92${provider.logo_path}` }}
        style={styles.logo}
        contentFit="cover"
        transition={200}
      />
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {provider.provider_name}
        </Text>
        <Text style={[styles.type, isTransactional && styles.typeTransactional]}>
          {priceLabel ?? TYPE_LABELS[type]}
        </Text>
      </View>
      <Ionicons
        name="open-outline"
        size={14}
        color={isTransactional ? "#0bb3f5" : Colors.dark.textMuted}
      />
    </Pressable>
  );
}

export type PriceMap = Map<string, { rent?: number; buy?: number }>;

const STRIP_SUFFIXES = /\s+(plus|premium|prime video|prime|video|movies|on demand|free|channel|tv\+)\s*$/i;

const PROVIDER_ALIASES: Record<string, string> = {
  "fandango at home": "vudu",
  "fandango": "vudu",
  "amazon prime video": "amazon",
  "amazon prime": "amazon",
  "amazon video": "amazon",
  "google play movies": "google play",
  "youtube movies": "youtube",
  "microsoft movies & tv": "microsoft",
  "microsoft store": "microsoft",
  "apple tv+": "apple tv",
};

function normalizeProviderName(name: string): string {
  const stripped = name.toLowerCase().replace(STRIP_SUFFIXES, "").replace(/\s+/g, " ").trim();
  return PROVIDER_ALIASES[stripped] ?? PROVIDER_ALIASES[name.toLowerCase()] ?? stripped;
}

function lookupPrice(tmdbName: string, priceMap: PriceMap): { rent?: number; buy?: number } | undefined {
  if (!priceMap || priceMap.size === 0) return undefined;
  const needle = normalizeProviderName(tmdbName);
  for (const [key, val] of priceMap) {
    if (needle === key || needle.includes(key) || key.includes(needle)) return val;
  }
  return undefined;
}

function shouldShowProvider(providerName: string, type: "stream" | "rent" | "buy" | "ads" | "free", priceMap: PriceMap | undefined): boolean {
  return true;
}

interface ProviderSectionProps {
  title: string;
  providers: WatchProvider[];
  type: "stream" | "rent" | "buy" | "ads" | "free";
  tmdbLink?: string;
  contentTitle?: string;
  mediaType?: string;
  applePrice?: { rent?: number; buy?: number };
  priceMap?: PriceMap;
  titleId?: string | number;
  showPricingButton?: boolean;
  onShowPricing?: () => void;
  pricingLoading?: boolean;
}

export function ProviderSection({ title, providers, type, tmdbLink, contentTitle, mediaType, applePrice, priceMap, titleId, showPricingButton, onShowPricing, pricingLoading }: ProviderSectionProps) {
  if (!providers || providers.length === 0) return null;

  const visible = providers.filter((p) => shouldShowProvider(p.provider_name, type, priceMap));
  if (priceMap && priceMap.size > 0 && visible.length === 0) return null;

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {showPricingButton && (
          <Pressable
            onPress={onShowPricing}
            style={({ pressed }) => [styles.showPricingBtn, { opacity: pressed ? 0.6 : 1 }]}
            hitSlop={8}
          >
            {pricingLoading ? (
              <ActivityIndicator size="small" color={Colors.dark.accent} />
            ) : (
              <Text style={styles.showPricingText}>Show Pricing</Text>
            )}
          </Pressable>
        )}
      </View>
      <View style={styles.grid}>
        {(priceMap && priceMap.size > 0 ? visible : providers).map((p) => {
          let priceLabel: string | undefined;
          const entry = priceMap
            ? lookupPrice(p.provider_name, priceMap)
            : applePrice;
          if (entry) {
            const price = type === "rent" ? entry.rent : entry.buy;
            if (price !== undefined) {
              priceLabel = type === "rent" ? `$${price.toFixed(2)} Rent` : `$${price.toFixed(2)} Buy`;
            }
          }
          return (
            <ProviderBadge
              key={p.provider_id}
              provider={p}
              type={type}
              tmdbLink={tmdbLink}
              contentTitle={contentTitle}
              mediaType={mediaType}
              priceLabel={priceLabel}
              titleId={titleId}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.dark.surfaceElevated,
    borderRadius: 10,
    padding: 8,
    gap: 10,
    minWidth: 140,
  },
  containerTransactional: {
    borderWidth: 1,
    borderColor: "rgba(11,179,245,0.25)",
    backgroundColor: "#1c1c2e",
  },
  logo: {
    width: 36,
    height: 36,
    borderRadius: 8,
  },
  info: {
    flex: 1,
  },
  name: {
    color: Colors.dark.text,
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
  },
  type: {
    color: Colors.dark.textSecondary,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    marginTop: 1,
  },
  typeTransactional: {
    color: "#0bb3f5",
    fontFamily: "Inter_500Medium",
  },
  section: {
    marginTop: 16,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  sectionTitle: {
    color: Colors.dark.textSecondary,
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  showPricingBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "rgba(11,179,245,0.4)",
    backgroundColor: "transparent",
  },
  showPricingText: {
    color: "#0bb3f5",
    fontSize: 11,
    fontFamily: "Inter_500Medium",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
});
