import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, router } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import * as Notifications from "expo-notifications";
import React, { useEffect, useState, useCallback, useRef } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { queryClient } from "@/lib/query-client";
import { restoreQueryCache } from "@/lib/offline-cache";
import { checkAndScheduleUpcomingEpisodes } from "@/lib/episode-notifications";
import { checkPriceDrops } from "@/lib/price-drop-notifications";
import { recordInstallDate, maybeRequestReview } from "@/lib/store-review";
import { FilterContext, ActorSuggestion } from "@/lib/filter-context";
import { FriendsProvider } from "@/lib/friends-context";
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { StatusBar } from "expo-status-bar";
import { initAnalytics } from "@/analytics/track";
import { useScreenTracking } from "@/hooks/useScreenTracking";

function handleNotificationNavigation(data: Record<string, any>) {
  const id = data.showId || data.itemId;
  const type = data.type;
  if (id && type) {
    router.push({ pathname: "/detail/[type]/[id]", params: { type, id: String(id) } });
  }
}

SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  useScreenTracking();
  return (
    <Stack screenOptions={{ headerBackTitle: "Back" }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="detail/[type]/[id]"
        options={{
          headerShown: false,
          presentation: "card",
          gestureEnabled: true,
          gestureDirection: "horizontal",
          fullScreenGestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="person/[id]"
        options={{
          headerShown: false,
          presentation: "card",
          gestureEnabled: true,
          gestureDirection: "horizontal",
          fullScreenGestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="see-all"
        options={{
          headerShown: false,
          presentation: "card",
          gestureEnabled: true,
          gestureDirection: "horizontal",
          fullScreenGestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="genre"
        options={{
          headerShown: false,
          presentation: "card",
          gestureEnabled: true,
          gestureDirection: "horizontal",
          fullScreenGestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="matchmaker"
        options={{
          headerShown: false,
          presentation: "card",
          gestureEnabled: true,
          gestureDirection: "horizontal",
          fullScreenGestureEnabled: true,
        }}
      />
      <Stack.Screen
        name="admin/analytics"
        options={{
          headerShown: false,
          presentation: "card",
          gestureEnabled: true,
          gestureDirection: "horizontal",
          fullScreenGestureEnabled: true,
        }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const applyActorRef = useRef<(actor: ActorSuggestion) => void>(() => {});
  const applyActorFilter = useCallback((actor: ActorSuggestion) => {
    applyActorRef.current(actor);
  }, []);
  const setApplyActorFilter = useCallback((fn: (actor: ActorSuggestion) => void) => {
    applyActorRef.current = fn;
  }, []);

  const [cacheRestored, setCacheRestored] = useState(false);

  useEffect(() => {
    initAnalytics();
    restoreQueryCache(queryClient)
      .catch(() => {})
      .finally(() => setCacheRestored(true));
  }, []);

  useEffect(() => {
    if (fontsLoaded && cacheRestored) {
      SplashScreen.hideAsync();
      recordInstallDate().catch(() => {});
      checkAndScheduleUpcomingEpisodes().catch(() => {});
      checkPriceDrops().catch(() => {});
      maybeRequestReview().catch(() => {});
    }
  }, [fontsLoaded, cacheRestored]);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data) {
        handleNotificationNavigation(data as Record<string, any>);
      }
    });

    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        const data = response.notification.request.content.data;
        if (data) {
          setTimeout(() => {
            handleNotificationNavigation(data as Record<string, any>);
          }, 500);
        }
      }
    });

    return () => subscription.remove();
  }, []);

  if (!fontsLoaded || !cacheRestored) return null;

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <FriendsProvider>
          <FilterContext.Provider value={{ applyActorFilter, setApplyActorFilter }}>
            <GestureHandlerRootView>
              <KeyboardProvider>
                <StatusBar style="light" />
                <RootLayoutNav />
              </KeyboardProvider>
            </GestureHandlerRootView>
          </FilterContext.Provider>
        </FriendsProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
