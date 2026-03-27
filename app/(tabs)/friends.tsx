import React, { useState, useCallback, useEffect } from "react";
import {
  StyleSheet,
  View,
  Text,
  Pressable,
  Share,
  TextInput,
  Modal,
  ScrollView,
  Alert,
  Platform,
  RefreshControl,
  KeyboardAvoidingView,
  Keyboard,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Linking from "expo-linking";
import { useQuery } from "@tanstack/react-query";
import { getDeviceId, getDisplayName, setDisplayName } from "@/lib/device-identity";
import { getApiUrl } from "@/lib/query-client";
import { useFriendsContext } from "@/lib/friends-context";

// App-native palette — matches Home/Search/Watchlist
const TINT = "#6366F1";
const TINT_LIGHT = "#818CF8";
const BLUE = "#60A5FA";
const GREEN = "#34C759";
const ORANGE = "#FF9F0A";
const RED = "#FF453A";
const BG = "#0A0A0F";
const SURFACE = "#141420";
const ELEVATED = "#1C1C2E";
const BORDER = "#2A2A3E";
const TEXT = "#FFFFFF";
const MUTED = "#5C5C6E";
const MUTED2 = "#8E8E9E";

function initials(name: string): string {
  return name.split(" ").map((w) => w[0]).join("").toUpperCase().slice(0, 2);
}

function AvatarCircle({ name, size = 44 }: { name: string; size?: number }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <LinearGradient
        colors={[TINT, TINT_LIGHT]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
      />
      <Text style={[styles.avatarText, { fontSize: size * 0.36 }]}>{initials(name || "?")}</Text>
    </View>
  );
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return `${Math.floor(d / 7)}w ago`;
}

function activityIcon(type: string): { name: string; color: string } {
  switch (type) {
    case "watchlist_add": return { name: "bookmark", color: BLUE };
    case "rated": return { name: "star", color: ORANGE };
    case "currently_watching": return { name: "play-circle", color: GREEN };
    case "season_complete": return { name: "checkmark-circle", color: GREEN };
    default: return { name: "film-outline", color: TINT };
  }
}

function activityLabel(activity: any): string {
  const name = activity.displayName ?? "Your friend";
  switch (activity.activityType) {
    case "watchlist_add": return `${name} added to watchlist`;
    case "rated": return `${name} rated ${activity.rating}/10`;
    case "currently_watching": return `${name} started watching`;
    case "season_complete": return `${name} finished Season ${activity.seasonNumber}`;
    default: return `${name} watched`;
  }
}

function ActivityCard({ activity }: { activity: any }) {
  const icon = activityIcon(activity.activityType);
  return (
    <View style={styles.activityCard}>
      <AvatarCircle name={activity.displayName ?? "?"} size={42} />
      <View style={styles.activityBody}>
        <View style={styles.activityRow}>
          <Ionicons name={icon.name as any} size={12} color={icon.color} style={{ marginRight: 5 }} />
          <Text style={styles.activityLabel}>{activityLabel(activity)}</Text>
        </View>
        <Text style={styles.activityTitle} numberOfLines={1}>{activity.titleName ?? "Unknown title"}</Text>
        <Text style={styles.activityTime}>{timeAgo(activity.createdAt)}</Text>
      </View>
      <View style={[styles.mediaTypePill, { backgroundColor: activity.mediaType === "movie" ? TINT + "22" : BLUE + "22" }]}>
        <Text style={[styles.mediaTypeText, { color: activity.mediaType === "movie" ? TINT_LIGHT : BLUE }]}>
          {activity.mediaType === "movie" ? "Film" : "TV"}
        </Text>
      </View>
    </View>
  );
}

function NotifCard({ notif, onRead }: { notif: any; onRead: () => void }) {
  return (
    <Pressable style={[styles.notifCard, !notif.isRead && styles.notifUnread]} onPress={onRead}>
      {!notif.isRead && <View style={styles.unreadDot} />}
      <View style={[styles.notifIconWrap, { backgroundColor: notif.type === "friend_accepted" ? GREEN + "22" : TINT + "22" }]}>
        <Ionicons
          name={notif.type === "friend_accepted" || notif.type === "friend_request" ? "people" : "notifications"}
          size={18}
          color={notif.type === "friend_accepted" ? GREEN : TINT_LIGHT}
        />
      </View>
      <Text style={styles.notifText} numberOfLines={3}>{notif.message}</Text>
      <Text style={styles.notifTime}>{timeAgo(notif.createdAt)}</Text>
    </Pressable>
  );
}

function RequestCard({ request, type, onAccept, onDecline }: {
  request: any; type: "incoming" | "outgoing";
  onAccept?: () => void; onDecline?: () => void;
}) {
  return (
    <View style={styles.requestCard}>
      <AvatarCircle name={request.displayName ?? "?"} size={46} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.friendName}>{request.displayName ?? "StreamWise User"}</Text>
        <Text style={styles.requestStatus}>
          {type === "incoming" ? "Wants to connect with you" : "Invitation sent"}
        </Text>
      </View>
      {type === "incoming" && (
        <View style={styles.requestActions}>
          <Pressable style={[styles.requestBtn, { backgroundColor: GREEN + "22" }]} onPress={onAccept}>
            <Ionicons name="checkmark" size={18} color={GREEN} />
          </Pressable>
          <Pressable style={[styles.requestBtn, { backgroundColor: RED + "22", marginLeft: 8 }]} onPress={onDecline}>
            <Ionicons name="close" size={18} color={RED} />
          </Pressable>
        </View>
      )}
      {type === "outgoing" && (
        <View style={styles.pendingPill}>
          <Text style={styles.pendingText}>Pending</Text>
        </View>
      )}
    </View>
  );
}

function FriendRow({ friend, onRemove }: { friend: any; onRemove: () => void }) {
  return (
    <View style={styles.friendRow}>
      <AvatarCircle name={friend.displayName ?? "?"} size={46} />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.friendName}>{friend.displayName ?? "StreamWise User"}</Text>
        <Text style={styles.friendSince}>
          Connected {new Date(friend.friendedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </Text>
      </View>
      <Pressable onPress={onRemove} hitSlop={12} style={styles.removeBtn}>
        <Ionicons name="person-remove-outline" size={18} color={MUTED} />
      </Pressable>
    </View>
  );
}

// The beautiful in-app invite card preview
function InviteCardPreview({ senderName, personalNote }: { senderName: string; personalNote: string }) {
  return (
    <View style={styles.inviteCardOuter}>
      <LinearGradient
        colors={["#0D1117", "#111827", "#0A0A0F"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.inviteCardGradient}
      >
        {/* Ambient glow */}
        <View style={styles.glowCircle} />

        {/* Brand mark */}
        <View style={styles.cardBrandRow}>
          <View style={styles.cardLogoMark}>
            <Ionicons name="film" size={14} color={TINT_LIGHT} />
          </View>
          <Text style={styles.cardBrandText}>StreamWise</Text>
        </View>

        {/* Headline */}
        <Text style={styles.cardHeadline}>Join me on StreamWise</Text>
        <Text style={styles.cardSubhead}>Let's share what we're watching</Text>

        {/* Sender */}
        <View style={styles.cardSenderRow}>
          <AvatarCircle name={senderName || "?"} size={34} />
          <View style={{ marginLeft: 10 }}>
            <Text style={styles.cardSenderLabel}>Invited by</Text>
            <Text style={styles.cardSenderName}>{senderName || "Your friend"}</Text>
          </View>
        </View>

        {/* Personal note */}
        {personalNote.trim().length > 0 && (
          <View style={styles.cardNoteBox}>
            <Text style={styles.cardNote}>"{personalNote.trim()}"</Text>
          </View>
        )}

        {/* CTA bar */}
        <View style={styles.cardCTABar}>
          <Text style={styles.cardCTA}>Tap to connect</Text>
          <Ionicons name="chevron-forward" size={14} color={TINT_LIGHT} />
        </View>
      </LinearGradient>
    </View>
  );
}

// Invite compose sheet
function InviteComposeSheet({ visible, myName, onShare, onClose, loading }: {
  visible: boolean;
  myName: string;
  onShare: (note: string) => void;
  onClose: () => void;
  loading: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [note, setNote] = useState("");

  useEffect(() => { if (!visible) setNote(""); }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <Pressable style={styles.sheetOverlay} onPress={() => { Keyboard.dismiss(); onClose(); }} />
        <View style={[styles.sheetContainer, { paddingBottom: Math.max(insets.bottom, 24) }]}>
          <View style={styles.sheetHandle} />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <Text style={styles.sheetTitle}>Invite a Friend</Text>
            <Text style={styles.sheetSubtitle}>
              Your friend taps once and you're instantly connected
            </Text>

            {/* Personal message first — visible above keyboard */}
            <Text style={styles.noteLabel}>Add a personal message (optional)</Text>
            <TextInput
              style={styles.noteInput}
              value={note}
              onChangeText={setNote}
              placeholder="e.g. I've been using this to track everything we watch"
              placeholderTextColor={MUTED}
              multiline
              maxLength={120}
              blurOnSubmit
              returnKeyType="done"
              onSubmitEditing={() => Keyboard.dismiss()}
            />

            {/* Card preview below */}
            <InviteCardPreview senderName={myName} personalNote={note} />

            {/* Share button */}
            <Pressable
              style={[styles.shareBtn, loading && { opacity: 0.7 }]}
              onPress={() => { Keyboard.dismiss(); onShare(note); }}
              disabled={loading}
            >
              <LinearGradient
                colors={[TINT, TINT_LIGHT]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.shareBtnGrad}
              >
                <Ionicons name="share-outline" size={18} color="#fff" />
                <Text style={styles.shareBtnText}>{loading ? "Preparing…" : "Share Invite"}</Text>
              </LinearGradient>
            </Pressable>

            <Pressable style={styles.cancelLink} onPress={() => { Keyboard.dismiss(); onClose(); }}>
              <Text style={styles.cancelLinkText}>Cancel</Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Invite acceptance screen (deep link)
function InviteAcceptModal({ visible, inviterName, onAccept, onDecline, accepting }: {
  visible: boolean;
  inviterName: string;
  onAccept: () => void;
  onDecline: () => void;
  accepting: boolean;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.acceptOverlay}>
        <View style={styles.acceptCard}>
          <LinearGradient
            colors={["#0D1117", "#111827"]}
            style={StyleSheet.absoluteFill}
          />
          {/* Glow */}
          <View style={[styles.glowCircle, { top: -60, right: -40, opacity: 0.4 }]} />

          <View style={styles.acceptTop}>
            <View style={styles.cardLogoMark}>
              <Ionicons name="film" size={16} color={TINT_LIGHT} />
            </View>
            <Text style={styles.acceptBrand}>StreamWise</Text>
          </View>

          <AvatarCircle name={inviterName || "?"} size={72} />
          <Text style={styles.acceptInviterName}>{inviterName || "Someone"}</Text>
          <Text style={styles.acceptHeadline}>invited you to connect</Text>
          <Text style={styles.acceptBody}>
            Join StreamWise and automatically share watchlists, ratings, and what you're watching with each other.
          </Text>

          <Pressable
            style={[styles.acceptBtn, accepting && { opacity: 0.7 }]}
            onPress={onAccept}
            disabled={accepting}
          >
            <LinearGradient
              colors={[TINT, TINT_LIGHT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.acceptBtnGrad}
            >
              <Ionicons name="people" size={18} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.acceptBtnText}>{accepting ? "Connecting…" : "Accept Friend Invite"}</Text>
            </LinearGradient>
          </Pressable>

          <Pressable style={styles.declineLink} onPress={onDecline}>
            <Text style={styles.declineLinkText}>No thanks</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// Name setup modal
function NameSetupModal({ visible, onSave }: { visible: boolean; onSave: (name: string) => void }) {
  const [input, setInput] = useState("");
  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.acceptOverlay}>
        <View style={[styles.acceptCard, { paddingTop: 32 }]}>
          <LinearGradient colors={["#0D1117", "#111827"]} style={StyleSheet.absoluteFill} />
          <View style={[styles.cardLogoMark, { width: 52, height: 52, borderRadius: 16 }]}>
            <Ionicons name="person-outline" size={24} color={TINT_LIGHT} />
          </View>
          <Text style={[styles.acceptHeadline, { marginTop: 16 }]}>What's your name?</Text>
          <Text style={styles.acceptBody}>Friends will see this when you share activity</Text>
          <TextInput
            style={styles.nameInput}
            value={input}
            onChangeText={setInput}
            placeholder="Your name"
            placeholderTextColor={MUTED}
            autoFocus
            maxLength={40}
            returnKeyType="done"
            onSubmitEditing={() => { if (input.trim()) onSave(input.trim()); }}
          />
          <Pressable
            style={[styles.acceptBtn, { marginTop: 8 }]}
            onPress={() => { if (input.trim()) onSave(input.trim()); }}
          >
            <LinearGradient
              colors={[TINT, TINT_LIGHT]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.acceptBtnGrad}
            >
              <Text style={styles.acceptBtnText}>Continue</Text>
            </LinearGradient>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export default function FriendsTab() {
  const insets = useSafeAreaInsets();
  const { refreshUnread } = useFriendsContext();
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [myName, setMyName] = useState<string | null>(null);
  const [showNameModal, setShowNameModal] = useState(false);
  const [showComposeSheet, setShowComposeSheet] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [activeSection, setActiveSection] = useState<"feed" | "friends" | "notifications">("feed");
  const [pendingInvite, setPendingInvite] = useState<{ code: string; inviterName: string } | null>(null);
  const [accepting, setAccepting] = useState(false);

  const apiUrl = getApiUrl();

  useEffect(() => {
    (async () => {
      const id = await getDeviceId();
      const name = await getDisplayName();
      setDeviceId(id);
      setMyName(name);
      if (!name) setShowNameModal(true);
    })();
  }, []);

  // Handle deep link invite
  const url = Linking.useURL();
  useEffect(() => {
    if (!url) return;
    const parsed = Linking.parse(url);
    const path = parsed.path ?? "";
    if (path.includes("friends/invite/")) {
      const code = path.split("friends/invite/")[1]?.split("?")[0];
      if (code) lookupInvite(code);
    }
  }, [url]);

  async function lookupInvite(code: string) {
    try {
      const res = await fetch(new URL(`/api/friends/invite/${code}`, apiUrl).toString());
      if (res.ok) {
        const data = await res.json();
        setPendingInvite({ code, inviterName: data.displayName ?? "Your friend" });
      }
    } catch {}
  }

  // Data queries
  const { data: friendsData, refetch: refetchFriends } = useQuery({
    queryKey: ["/api/friends", deviceId],
    queryFn: async () => {
      if (!deviceId) return { friends: [] };
      const res = await fetch(new URL(`/api/friends?deviceId=${encodeURIComponent(deviceId)}`, apiUrl).toString());
      return res.json();
    },
    enabled: !!deviceId,
    staleTime: 30000,
  });

  const { data: requestsData, refetch: refetchRequests } = useQuery({
    queryKey: ["/api/friends/requests", deviceId],
    queryFn: async () => {
      if (!deviceId) return { incoming: [], outgoing: [] };
      const res = await fetch(new URL(`/api/friends/requests?deviceId=${encodeURIComponent(deviceId)}`, apiUrl).toString());
      return res.json();
    },
    enabled: !!deviceId,
    staleTime: 15000,
  });

  const { data: activityData, refetch: refetchActivity } = useQuery({
    queryKey: ["/api/friends/activity", deviceId],
    queryFn: async () => {
      if (!deviceId) return { activities: [] };
      const res = await fetch(new URL(`/api/friends/activity?deviceId=${encodeURIComponent(deviceId)}`, apiUrl).toString());
      return res.json();
    },
    enabled: !!deviceId,
    staleTime: 30000,
  });

  const { data: notifData, refetch: refetchNotifs } = useQuery({
    queryKey: ["/api/friends/notifications", deviceId],
    queryFn: async () => {
      if (!deviceId) return { notifications: [] };
      const res = await fetch(new URL(`/api/friends/notifications?deviceId=${encodeURIComponent(deviceId)}`, apiUrl).toString());
      return res.json();
    },
    enabled: !!deviceId,
    staleTime: 15000,
  });

  const friends = friendsData?.friends ?? [];
  const incoming = requestsData?.incoming ?? [];
  const outgoing = requestsData?.outgoing ?? [];
  const activities = activityData?.activities ?? [];
  const notifications = notifData?.notifications ?? [];
  const unreadNotifs = notifications.filter((n: any) => !n.isRead).length;

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refetchFriends(), refetchRequests(), refetchActivity(), refetchNotifs()]);
    refreshUnread();
    setRefreshing(false);
  }, [refetchFriends, refetchRequests, refetchActivity, refetchNotifs, refreshUnread]);

  async function handleNameSave(name: string) {
    await setDisplayName(name);
    setMyName(name);
    setShowNameModal(false);
  }

  // Invite + share
  async function handleShareInvite(personalNote: string) {
    if (!deviceId) return;
    setShareLoading(true);
    try {
      // 1. Create or reuse invite token
      const res = await fetch(new URL("/api/friends/invite", apiUrl).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId, displayName: myName }),
      });
      if (!res.ok) throw new Error(`Server error ${res.status}`);
      const data = await res.json();
      const token = data.code as string;
      if (!token) throw new Error("No invite code returned");

      // 2. Build invite URL and message
      const inviteUrl = `https://streamwise.live/friends/invite/${token}`;
      const note = personalNote.trim();
      const sender = myName ?? "Someone";

      let message = `${sender} is inviting you to StreamWise`;
      if (note) message += `\n\n"${note}"`;
      message += `\n\nJoin me — we'll share what we're watching →`;

      await Share.share({ message, url: inviteUrl, title: "Join me on StreamWise" });
      setShowComposeSheet(false);
    } catch (err) {
      if (__DEV__) console.error("[Invite] share error:", err);
      Alert.alert("Error", "Could not create invite. Please try again.");
    } finally {
      setShareLoading(false);
    }
  }

  async function handleAcceptInvite() {
    if (!pendingInvite || !deviceId) return;
    setAccepting(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      const res = await fetch(new URL("/api/friends/accept-invite", apiUrl).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ inviteCode: pendingInvite.code, deviceId, displayName: myName }),
      });
      const data = await res.json();
      const inviterName = pendingInvite.inviterName;
      setPendingInvite(null);
      if (data.status === "accepted" || data.status === "already_friends") {
        setTimeout(() => {
          Alert.alert(
            "You're connected!",
            `You and ${inviterName} are now friends on StreamWise. Their shared activity will appear here automatically.`
          );
        }, 300);
        onRefresh();
      }
    } catch {
      Alert.alert("Error", "Could not connect. Please try again.");
    } finally {
      setAccepting(false);
    }
  }

  async function handleAcceptRequest(friendDeviceId: string) {
    if (!deviceId) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await fetch(new URL("/api/friends/accept", apiUrl).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, friendDeviceId, displayName: myName }),
    });
    await onRefresh();
    refreshUnread();
  }

  async function handleDeclineRequest(friendDeviceId: string) {
    if (!deviceId) return;
    await fetch(new URL("/api/friends/decline", apiUrl).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId, friendDeviceId }),
    });
    await onRefresh();
  }

  function handleRemoveFriend(friendDeviceId: string, friendName: string) {
    Alert.alert(`Remove ${friendName}?`, "They won't be able to see your activity anymore.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          await fetch(new URL("/api/friends/remove", apiUrl).toString(), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ deviceId, friendDeviceId }),
          });
          await onRefresh();
        },
      },
    ]);
  }

  async function handleMarkAllRead() {
    if (!deviceId) return;
    await fetch(new URL("/api/friends/notifications/read", apiUrl).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId }),
    });
    await refetchNotifs();
    refreshUnread();
  }

  const hasPending = incoming.length > 0 || outgoing.length > 0;
  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const bottomPad = Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={[styles.container, { paddingTop: topPad }]}>
      {/* Name setup */}
      <NameSetupModal visible={showNameModal} onSave={handleNameSave} />

      {/* Invite compose sheet */}
      <InviteComposeSheet
        visible={showComposeSheet}
        myName={myName ?? ""}
        onShare={handleShareInvite}
        onClose={() => setShowComposeSheet(false)}
        loading={shareLoading}
      />

      {/* Invite acceptance (deep link) */}
      {pendingInvite && (
        <InviteAcceptModal
          visible={!!pendingInvite}
          inviterName={pendingInvite.inviterName}
          onAccept={handleAcceptInvite}
          onDecline={() => setPendingInvite(null)}
          accepting={accepting}
        />
      )}

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Friends</Text>
        {friends.length > 0 && (
          <View style={styles.friendCountPill}>
            <Text style={styles.friendCountText}>{friends.length}</Text>
          </View>
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: bottomPad + 90 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={TINT_LIGHT} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Invite banner */}
        <Pressable
          style={({ pressed }) => [styles.inviteBanner, { opacity: pressed ? 0.9 : 1 }]}
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); setShowComposeSheet(true); }}
        >
          <LinearGradient
            colors={["#1A1A2E", "#0D1117"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.inviteBannerGrad}
          >
            <View style={styles.inviteBannerLeft}>
              <View style={styles.inviteIconWrap}>
                <Ionicons name="person-add" size={22} color={TINT_LIGHT} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.inviteBannerTitle}>Invite a Friend</Text>
                <Text style={styles.inviteBannerSub}>Share what you're watching automatically</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={MUTED} />
          </LinearGradient>
        </Pressable>

        {/* Pending requests */}
        {hasPending && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Requests</Text>
            {incoming.map((r: any) => (
              <RequestCard
                key={r.deviceId}
                request={r}
                type="incoming"
                onAccept={() => handleAcceptRequest(r.deviceId)}
                onDecline={() => handleDeclineRequest(r.deviceId)}
              />
            ))}
            {outgoing.map((r: any) => (
              <RequestCard key={r.deviceId} request={r} type="outgoing" />
            ))}
          </View>
        )}

        {/* Segment control */}
        <View style={styles.segRow}>
          {(["feed", "friends", "notifications"] as const).map((seg) => (
            <Pressable
              key={seg}
              style={[styles.segBtn, activeSection === seg && styles.segBtnActive]}
              onPress={() => {
                setActiveSection(seg);
                if (seg === "notifications" && unreadNotifs > 0) handleMarkAllRead();
              }}
            >
              <Text style={[styles.segText, activeSection === seg && styles.segTextActive]}>
                {seg === "feed" ? "Activity" : seg === "friends" ? "Friends" : "Inbox"}
                {seg === "notifications" && unreadNotifs > 0 ? ` · ${unreadNotifs}` : ""}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Content */}
        <View style={styles.content}>
          {activeSection === "feed" && (
            activities.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconWrap}>
                  <Ionicons name="film-outline" size={32} color={MUTED} />
                </View>
                <Text style={styles.emptyTitle}>No activity yet</Text>
                <Text style={styles.emptyBody}>
                  {friends.length === 0
                    ? "Invite friends to see what everyone's watching"
                    : "Your friends' shared activity will appear here"}
                </Text>
              </View>
            ) : (
              activities.map((a: any) => <ActivityCard key={a.id} activity={a} />)
            )
          )}

          {activeSection === "friends" && (
            friends.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconWrap}>
                  <Ionicons name="people-outline" size={32} color={MUTED} />
                </View>
                <Text style={styles.emptyTitle}>No friends yet</Text>
                <Text style={styles.emptyBody}>Tap Invite a Friend to get started</Text>
              </View>
            ) : (
              friends.map((f: any) => (
                <FriendRow
                  key={f.deviceId}
                  friend={f}
                  onRemove={() => handleRemoveFriend(f.deviceId, f.displayName ?? "this person")}
                />
              ))
            )
          )}

          {activeSection === "notifications" && (
            notifications.length === 0 ? (
              <View style={styles.emptyState}>
                <View style={styles.emptyIconWrap}>
                  <Ionicons name="notifications-outline" size={32} color={MUTED} />
                </View>
                <Text style={styles.emptyTitle}>No notifications</Text>
                <Text style={styles.emptyBody}>Friend activity and updates will appear here</Text>
              </View>
            ) : (
              notifications.map((n: any) => (
                <NotifCard key={n.id} notif={n} onRead={handleMarkAllRead} />
              ))
            )
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 8,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "700",
    color: TEXT,
    fontFamily: "Inter_700Bold",
    letterSpacing: -0.5,
  },
  friendCountPill: {
    marginLeft: 10,
    backgroundColor: TINT + "33",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: TINT + "55",
  },
  friendCountText: {
    color: TINT_LIGHT,
    fontSize: 12,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  // Invite banner
  inviteBanner: {
    marginHorizontal: 16,
    marginBottom: 16,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: TINT + "33",
  },
  inviteBannerGrad: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
  },
  inviteBannerLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  inviteIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: TINT + "22",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: TINT + "44",
  },
  inviteBannerTitle: {
    color: TEXT,
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    marginBottom: 2,
  },
  inviteBannerSub: {
    color: MUTED2,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  // Sections
  section: {
    marginBottom: 8,
  },
  sectionLabel: {
    color: MUTED,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
    textTransform: "uppercase",
    marginHorizontal: 20,
    marginBottom: 10,
  },
  // Segment control
  segRow: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: SURFACE,
    borderRadius: 12,
    padding: 3,
    borderWidth: 1,
    borderColor: BORDER,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 10,
  },
  segBtnActive: {
    backgroundColor: ELEVATED,
  },
  segText: {
    color: MUTED,
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Inter_600SemiBold",
  },
  segTextActive: {
    color: TEXT,
  },
  content: {
    paddingHorizontal: 16,
  },
  // Activity card
  activityCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  activityBody: {
    flex: 1,
    marginLeft: 12,
  },
  activityRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 3,
  },
  activityLabel: {
    color: MUTED2,
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "Inter_600SemiBold",
  },
  activityTitle: {
    color: TEXT,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    marginBottom: 3,
  },
  activityTime: {
    color: MUTED,
    fontSize: 11,
  },
  mediaTypePill: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  mediaTypeText: {
    fontSize: 11,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  // Request card
  requestCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    marginHorizontal: 16,
    borderWidth: 1,
    borderColor: BORDER,
  },
  requestStatus: {
    color: MUTED2,
    fontSize: 13,
    marginTop: 2,
  },
  requestActions: {
    flexDirection: "row",
  },
  requestBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  pendingPill: {
    backgroundColor: ORANGE + "22",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pendingText: {
    color: ORANGE,
    fontSize: 12,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  // Friend row
  friendRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  friendName: {
    color: TEXT,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  friendSince: {
    color: MUTED,
    fontSize: 12,
    marginTop: 2,
  },
  removeBtn: {
    padding: 8,
  },
  // Notification card
  notifCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: SURFACE,
    borderRadius: 14,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  notifUnread: {
    borderLeftWidth: 2,
    borderLeftColor: TINT_LIGHT,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: TINT_LIGHT,
    marginRight: 10,
    flexShrink: 0,
  },
  notifIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
    flexShrink: 0,
  },
  notifText: {
    flex: 1,
    color: TEXT,
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Inter_400Regular",
  },
  notifTime: {
    color: MUTED,
    fontSize: 11,
    marginLeft: 8,
    flexShrink: 0,
  },
  // Avatar
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  avatarText: {
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    color: "#fff",
    zIndex: 1,
  },
  // Empty state
  emptyState: {
    alignItems: "center",
    paddingVertical: 52,
    paddingHorizontal: 32,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: SURFACE,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: {
    color: TEXT,
    fontSize: 18,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
  },
  emptyBody: {
    color: MUTED2,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    fontFamily: "Inter_400Regular",
  },
  // Invite card
  inviteCardOuter: {
    borderRadius: 20,
    overflow: "hidden",
    marginBottom: 20,
    borderWidth: 1,
    borderColor: TINT + "44",
  },
  inviteCardGradient: {
    padding: 24,
    minHeight: 200,
    overflow: "hidden",
  },
  glowCircle: {
    position: "absolute",
    top: -80,
    right: -60,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: TINT,
    opacity: 0.15,
  },
  cardBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  cardLogoMark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: TINT + "44",
    borderWidth: 1,
    borderColor: TINT + "88",
    alignItems: "center",
    justifyContent: "center",
  },
  cardBrandText: {
    color: TINT_LIGHT,
    fontSize: 13,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    letterSpacing: 0.5,
  },
  cardHeadline: {
    color: TEXT,
    fontSize: 22,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  cardSubhead: {
    color: MUTED2,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    marginBottom: 20,
  },
  cardSenderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  cardSenderLabel: {
    color: MUTED,
    fontSize: 11,
    fontFamily: "Inter_400Regular",
  },
  cardSenderName: {
    color: TEXT,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  cardNoteBox: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  cardNote: {
    color: MUTED2,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    fontStyle: "italic",
    lineHeight: 19,
  },
  cardCTABar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  cardCTA: {
    color: TINT_LIGHT,
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Inter_600SemiBold",
  },
  // Compose sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheetContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: ELEVATED,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 24,
    paddingBottom: 40,
    borderWidth: 1,
    borderColor: BORDER,
    borderBottomWidth: 0,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: BORDER,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: 20,
  },
  sheetTitle: {
    color: TEXT,
    fontSize: 20,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    marginBottom: 6,
  },
  sheetSubtitle: {
    color: MUTED2,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    lineHeight: 20,
    marginBottom: 20,
  },
  noteLabel: {
    color: MUTED,
    fontSize: 12,
    fontWeight: "600",
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 0.5,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  noteInput: {
    backgroundColor: SURFACE,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: TEXT,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    borderWidth: 1,
    borderColor: BORDER,
    marginBottom: 16,
    minHeight: 60,
    textAlignVertical: "top",
  },
  shareBtn: {
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 4,
  },
  shareBtnGrad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
    gap: 10,
  },
  shareBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  cancelLink: {
    paddingVertical: 12,
    alignItems: "center",
  },
  cancelLinkText: {
    color: MUTED2,
    fontSize: 14,
  },
  // Accept modal
  acceptOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.75)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  acceptCard: {
    width: "100%",
    maxWidth: 380,
    borderRadius: 28,
    padding: 32,
    alignItems: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: TINT + "44",
  },
  acceptTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 24,
  },
  acceptBrand: {
    color: TINT_LIGHT,
    fontSize: 15,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  acceptInviterName: {
    color: TEXT,
    fontSize: 24,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
    marginTop: 14,
    marginBottom: 4,
  },
  acceptHeadline: {
    color: MUTED2,
    fontSize: 16,
    marginBottom: 16,
  },
  acceptBody: {
    color: MUTED2,
    fontSize: 14,
    textAlign: "center",
    lineHeight: 21,
    fontFamily: "Inter_400Regular",
    marginBottom: 28,
  },
  acceptBtn: {
    width: "100%",
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 4,
  },
  acceptBtnGrad: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 15,
  },
  acceptBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Inter_700Bold",
  },
  declineLink: {
    paddingVertical: 12,
  },
  declineLinkText: {
    color: MUTED2,
    fontSize: 14,
  },
  nameInput: {
    width: "100%",
    backgroundColor: SURFACE,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: TEXT,
    fontSize: 16,
    borderWidth: 1,
    borderColor: BORDER,
    marginTop: 8,
    marginBottom: 16,
  },
});
