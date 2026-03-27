import { Router, Request, Response } from "express";
import { db } from "../db";
import {
  friendInvites,
  friendships,
  friendActivity,
  socialNotifications,
  friendSharingPrefs,
} from "@shared/schema";
import { eq, or, and, inArray, desc, ne, sql } from "drizzle-orm";

const router = Router();

function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "SW";
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// Get or create invite code for a device
router.post("/api/friends/invite", async (req: Request, res: Response) => {
  try {
    const { deviceId, displayName } = req.body as { deviceId: string; displayName?: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    // Check if device already has an active invite
    const existing = await db
      .select()
      .from(friendInvites)
      .where(eq(friendInvites.deviceId, deviceId))
      .limit(1);

    if (existing.length > 0) {
      return res.json({ code: existing[0].code, deviceId, displayName: existing[0].displayName });
    }

    const code = generateInviteCode();
    await db.insert(friendInvites).values({ code, deviceId, displayName: displayName ?? null });
    return res.json({ code, deviceId, displayName });
  } catch (err) {
    console.error("[friends] invite error:", err);
    return res.status(500).json({ error: "Failed to create invite" });
  }
});

// Preview an invite (get inviter's info without accepting)
router.get("/api/friends/invite/:code", async (req: Request, res: Response) => {
  try {
    const code = req.params.code?.toUpperCase();
    const invite = await db
      .select()
      .from(friendInvites)
      .where(eq(friendInvites.code, code))
      .limit(1);

    if (invite.length === 0) return res.status(404).json({ error: "Invite not found" });
    return res.json({ deviceId: invite[0].deviceId, displayName: invite[0].displayName });
  } catch (err) {
    return res.status(500).json({ error: "Failed to look up invite" });
  }
});

// Accept an invite — creates accepted friendship immediately (UI shows confirm screen first)
router.post("/api/friends/accept-invite", async (req: Request, res: Response) => {
  try {
    const { inviteCode, deviceId, displayName } = req.body as {
      inviteCode: string;
      deviceId: string;
      displayName?: string;
    };
    if (!inviteCode || !deviceId) return res.status(400).json({ error: "inviteCode and deviceId required" });

    const invite = await db
      .select()
      .from(friendInvites)
      .where(eq(friendInvites.code, inviteCode.toUpperCase()))
      .limit(1);

    if (invite.length === 0) return res.status(404).json({ error: "Invite code not found" });
    const inviterDeviceId = invite[0].deviceId;

    if (inviterDeviceId === deviceId) return res.status(400).json({ error: "Cannot friend yourself" });

    // Check if relationship already exists
    const existing = await db
      .select()
      .from(friendships)
      .where(
        or(
          and(eq(friendships.requesterDeviceId, inviterDeviceId), eq(friendships.recipientDeviceId, deviceId)),
          and(eq(friendships.requesterDeviceId, deviceId), eq(friendships.recipientDeviceId, inviterDeviceId))
        )
      )
      .limit(1);

    if (existing.length > 0) {
      if (existing[0].status === "accepted") return res.json({ status: "already_friends", friendDeviceId: inviterDeviceId, friendName: invite[0].displayName });
      // Upgrade pending to accepted
      await db
        .update(friendships)
        .set({ status: "accepted", updatedAt: new Date() })
        .where(eq(friendships.id, existing[0].id));
      return res.json({ status: "accepted", friendDeviceId: inviterDeviceId, friendName: invite[0].displayName });
    }

    // Create accepted friendship directly (user confirmed in UI)
    await db.insert(friendships).values({
      requesterDeviceId: inviterDeviceId,
      requesterName: invite[0].displayName,
      recipientDeviceId: deviceId,
      recipientName: displayName ?? null,
      status: "accepted",
    });

    // Notify the inviter that their invite was accepted
    const notifKey = `invite_accepted:${inviterDeviceId}:${deviceId}`;
    await db
      .insert(socialNotifications)
      .values({
        deviceId: inviterDeviceId,
        type: "friend_accepted",
        actorDeviceId: deviceId,
        actorName: displayName ?? "Someone",
        message: `${displayName ?? "Someone"} accepted your StreamWise invite — you're now friends!`,
        isRead: false,
        dedupeKey: notifKey,
      })
      .onConflictDoNothing();

    return res.json({ status: "accepted", friendDeviceId: inviterDeviceId, friendName: invite[0].displayName });
  } catch (err) {
    console.error("[friends] accept-invite error:", err);
    return res.status(500).json({ error: "Failed to process invite" });
  }
});

// Accept a pending friendship request
router.post("/api/friends/accept", async (req: Request, res: Response) => {
  try {
    const { deviceId, friendDeviceId, displayName } = req.body as {
      deviceId: string;
      friendDeviceId: string;
      displayName?: string;
    };

    await db
      .update(friendships)
      .set({ status: "accepted", updatedAt: new Date(), recipientName: displayName ?? null })
      .where(
        and(
          eq(friendships.requesterDeviceId, friendDeviceId),
          eq(friendships.recipientDeviceId, deviceId),
          eq(friendships.status, "pending")
        )
      );

    // Notify the requester their request was accepted
    const notifKey = `friend_accepted:${deviceId}:${friendDeviceId}`;
    await db
      .insert(socialNotifications)
      .values({
        deviceId: friendDeviceId,
        type: "friend_accepted",
        actorDeviceId: deviceId,
        actorName: displayName ?? "Your friend",
        message: `${displayName ?? "Your friend"} accepted your friend request`,
        isRead: false,
        dedupeKey: notifKey,
      })
      .onConflictDoNothing();

    return res.json({ status: "accepted" });
  } catch (err) {
    console.error("[friends] accept error:", err);
    return res.status(500).json({ error: "Failed to accept friend request" });
  }
});

// Decline a pending friendship request
router.post("/api/friends/decline", async (req: Request, res: Response) => {
  try {
    const { deviceId, friendDeviceId } = req.body as { deviceId: string; friendDeviceId: string };
    await db
      .update(friendships)
      .set({ status: "declined", updatedAt: new Date() })
      .where(
        and(
          eq(friendships.requesterDeviceId, friendDeviceId),
          eq(friendships.recipientDeviceId, deviceId)
        )
      );
    return res.json({ status: "declined" });
  } catch (err) {
    return res.status(500).json({ error: "Failed to decline" });
  }
});

// Remove a friend
router.post("/api/friends/remove", async (req: Request, res: Response) => {
  try {
    const { deviceId, friendDeviceId } = req.body as { deviceId: string; friendDeviceId: string };
    await db
      .update(friendships)
      .set({ status: "removed", updatedAt: new Date() })
      .where(
        or(
          and(eq(friendships.requesterDeviceId, deviceId), eq(friendships.recipientDeviceId, friendDeviceId)),
          and(eq(friendships.requesterDeviceId, friendDeviceId), eq(friendships.recipientDeviceId, deviceId))
        )
      );
    return res.json({ status: "removed" });
  } catch (err) {
    return res.status(500).json({ error: "Failed to remove friend" });
  }
});

// Get friends list
router.get("/api/friends", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.query as { deviceId: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    const rows = await db
      .select()
      .from(friendships)
      .where(
        and(
          or(
            eq(friendships.requesterDeviceId, deviceId),
            eq(friendships.recipientDeviceId, deviceId)
          ),
          eq(friendships.status, "accepted")
        )
      );

    const friends = rows.map((f) => {
      const isRequester = f.requesterDeviceId === deviceId;
      return {
        deviceId: isRequester ? f.recipientDeviceId : f.requesterDeviceId,
        displayName: isRequester ? f.recipientName : f.requesterName,
        friendedAt: f.updatedAt,
      };
    });

    return res.json({ friends });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get friends" });
  }
});

// Get pending friend requests (incoming and outgoing)
router.get("/api/friends/requests", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.query as { deviceId: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    const rows = await db
      .select()
      .from(friendships)
      .where(
        and(
          or(
            eq(friendships.requesterDeviceId, deviceId),
            eq(friendships.recipientDeviceId, deviceId)
          ),
          eq(friendships.status, "pending")
        )
      );

    const incoming = rows
      .filter((f) => f.recipientDeviceId === deviceId)
      .map((f) => ({ deviceId: f.requesterDeviceId, displayName: f.requesterName, createdAt: f.createdAt }));

    const outgoing = rows
      .filter((f) => f.requesterDeviceId === deviceId)
      .map((f) => ({ deviceId: f.recipientDeviceId, displayName: f.recipientName, createdAt: f.createdAt }));

    return res.json({ incoming, outgoing });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get requests" });
  }
});

// Push friend activity
router.post("/api/friends/activity", async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      deviceId: string;
      displayName?: string;
      activityType: string;
      titleId: number;
      mediaType: string;
      titleName?: string;
      posterPath?: string;
      rating?: number;
      seasonNumber?: number;
      episodeNumber?: number;
    };

    if (!body.deviceId || !body.activityType || !body.titleId || !body.mediaType) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // Get sharing prefs
    const prefs = await db
      .select()
      .from(friendSharingPrefs)
      .where(eq(friendSharingPrefs.deviceId, body.deviceId))
      .limit(1);

    const sharePrefs = prefs[0] ?? { shareWatchlist: true, shareWatched: true, shareCurrentlyWatching: true };

    // Check if this activity type is allowed
    const allowed =
      (body.activityType === "watchlist_add" && sharePrefs.shareWatchlist) ||
      (body.activityType === "rated" && sharePrefs.shareWatched) ||
      (["currently_watching", "season_complete", "episode_watched"].includes(body.activityType) && sharePrefs.shareCurrentlyWatching);

    if (!allowed) return res.json({ ok: true, suppressed: true });

    await db.insert(friendActivity).values({
      deviceId: body.deviceId,
      displayName: body.displayName ?? null,
      activityType: body.activityType,
      titleId: body.titleId,
      mediaType: body.mediaType,
      titleName: body.titleName ?? null,
      posterPath: body.posterPath ?? null,
      rating: body.rating ?? null,
      seasonNumber: body.seasonNumber ?? null,
      episodeNumber: body.episodeNumber ?? null,
    });

    // Check for social overlap — find friends who also watched this
    const friends = await db
      .select()
      .from(friendships)
      .where(
        and(
          or(
            eq(friendships.requesterDeviceId, body.deviceId),
            eq(friendships.recipientDeviceId, body.deviceId)
          ),
          eq(friendships.status, "accepted")
        )
      );

    if (friends.length > 0 && body.activityType === "rated") {
      const friendDeviceIds = friends.map((f) =>
        f.requesterDeviceId === body.deviceId ? f.recipientDeviceId : f.requesterDeviceId
      );

      // Find friends who also rated this title
      const overlap = await db
        .select()
        .from(friendActivity)
        .where(
          and(
            inArray(friendActivity.deviceId, friendDeviceIds),
            eq(friendActivity.titleId, body.titleId),
            eq(friendActivity.activityType, "rated")
          )
        );

      if (overlap.length > 0) {
        const overlapNames = [...new Set(overlap.map((o) => o.displayName ?? "A friend"))];
        const names =
          overlapNames.length === 1
            ? overlapNames[0]
            : overlapNames.slice(0, -1).join(", ") + " and " + overlapNames.at(-1);
        const allNames = `${names} and you`;
        const msg = `${allNames} all watched ${body.titleName ?? "a title"}`;
        const dedupeKey = `overlap:${[body.deviceId, ...friendDeviceIds].sort().join(",")}:${body.titleId}`;

        await db
          .insert(socialNotifications)
          .values({
            deviceId: body.deviceId,
            type: "overlap",
            actorDeviceId: null,
            actorName: null,
            titleId: body.titleId,
            mediaType: body.mediaType,
            titleName: body.titleName ?? null,
            message: msg,
            isRead: false,
            dedupeKey,
          })
          .onConflictDoNothing();
      }

      // Notify friends of this activity
      for (const friendDeviceId of friendDeviceIds) {
        const dedupeKey = `activity:${body.deviceId}:${body.activityType}:${body.titleId}:${new Date().toISOString().slice(0, 13)}`;
        let msg = "";
        if (body.activityType === "rated" && body.rating) {
          msg = `${body.displayName ?? "Your friend"} rated ${body.titleName ?? "a title"} ${body.rating}/10`;
        } else if (body.activityType === "watchlist_add") {
          msg = `${body.displayName ?? "Your friend"} added ${body.titleName ?? "a title"} to their watchlist`;
        } else if (body.activityType === "currently_watching") {
          msg = `${body.displayName ?? "Your friend"} started watching ${body.titleName ?? "a series"}`;
        } else if (body.activityType === "season_complete") {
          msg = `${body.displayName ?? "Your friend"} finished Season ${body.seasonNumber} of ${body.titleName ?? "a series"}`;
        }
        if (msg) {
          await db
            .insert(socialNotifications)
            .values({
              deviceId: friendDeviceId,
              type: "friend_activity",
              actorDeviceId: body.deviceId,
              actorName: body.displayName ?? null,
              titleId: body.titleId,
              mediaType: body.mediaType,
              titleName: body.titleName ?? null,
              message: msg,
              isRead: false,
              dedupeKey,
            })
            .onConflictDoNothing();
        }
      }
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("[friends] activity error:", err);
    return res.status(500).json({ error: "Failed to push activity" });
  }
});

// Get friend activity feed
router.get("/api/friends/activity", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.query as { deviceId: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    // Get accepted friends
    const friends = await db
      .select()
      .from(friendships)
      .where(
        and(
          or(
            eq(friendships.requesterDeviceId, deviceId),
            eq(friendships.recipientDeviceId, deviceId)
          ),
          eq(friendships.status, "accepted")
        )
      );

    if (friends.length === 0) return res.json({ activities: [] });

    const friendDeviceIds = friends.map((f) =>
      f.requesterDeviceId === deviceId ? f.recipientDeviceId : f.requesterDeviceId
    );

    // Get sharing prefs for each friend
    const prefs = await db
      .select()
      .from(friendSharingPrefs)
      .where(inArray(friendSharingPrefs.deviceId, friendDeviceIds));

    const prefsMap = new Map(prefs.map((p) => [p.deviceId, p]));

    // Build allowed device/type filters
    const allowedDevices = friendDeviceIds.filter((fid) => {
      const p = prefsMap.get(fid) ?? { shareWatchlist: true, shareWatched: true, shareCurrentlyWatching: true };
      return p.shareWatchlist || p.shareWatched || p.shareCurrentlyWatching;
    });

    if (allowedDevices.length === 0) return res.json({ activities: [] });

    const activities = await db
      .select()
      .from(friendActivity)
      .where(inArray(friendActivity.deviceId, allowedDevices))
      .orderBy(desc(friendActivity.createdAt))
      .limit(50);

    // Filter by sharing prefs
    const filtered = activities.filter((a) => {
      const p = prefsMap.get(a.deviceId) ?? { shareWatchlist: true, shareWatched: true, shareCurrentlyWatching: true };
      if (a.activityType === "watchlist_add") return p.shareWatchlist;
      if (a.activityType === "rated") return p.shareWatched;
      if (["currently_watching", "season_complete", "episode_watched"].includes(a.activityType)) return p.shareCurrentlyWatching;
      return true;
    });

    return res.json({ activities: filtered });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get activity" });
  }
});

// Get notifications
router.get("/api/friends/notifications", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.query as { deviceId: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    const notifs = await db
      .select()
      .from(socialNotifications)
      .where(eq(socialNotifications.deviceId, deviceId))
      .orderBy(desc(socialNotifications.createdAt))
      .limit(30);

    return res.json({ notifications: notifs });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get notifications" });
  }
});

// Mark notifications as read
router.post("/api/friends/notifications/read", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.body as { deviceId: string };
    await db
      .update(socialNotifications)
      .set({ isRead: true })
      .where(and(eq(socialNotifications.deviceId, deviceId), eq(socialNotifications.isRead, false)));
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to mark read" });
  }
});

// Get unread notification count
router.get("/api/friends/notifications/unread-count", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.query as { deviceId: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(socialNotifications)
      .where(and(eq(socialNotifications.deviceId, deviceId), eq(socialNotifications.isRead, false)));

    // Also count incoming friend requests as unread
    const requestsResult = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(friendships)
      .where(
        and(
          eq(friendships.recipientDeviceId, deviceId),
          eq(friendships.status, "pending")
        )
      );

    const notifCount = result[0]?.count ?? 0;
    const requestCount = requestsResult[0]?.count ?? 0;

    return res.json({ count: notifCount + requestCount });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get count" });
  }
});

// Get sharing preferences
router.get("/api/friends/sharing-preferences", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.query as { deviceId: string };
    if (!deviceId) return res.status(400).json({ error: "deviceId required" });

    const prefs = await db
      .select()
      .from(friendSharingPrefs)
      .where(eq(friendSharingPrefs.deviceId, deviceId))
      .limit(1);

    if (prefs.length === 0) {
      return res.json({ shareWatchlist: true, shareWatched: true, shareCurrentlyWatching: true });
    }
    return res.json(prefs[0]);
  } catch (err) {
    return res.status(500).json({ error: "Failed to get prefs" });
  }
});

// Set sharing preferences
router.post("/api/friends/sharing-preferences", async (req: Request, res: Response) => {
  try {
    const { deviceId, shareWatchlist, shareWatched, shareCurrentlyWatching } = req.body as {
      deviceId: string;
      shareWatchlist: boolean;
      shareWatched: boolean;
      shareCurrentlyWatching: boolean;
    };

    await db
      .insert(friendSharingPrefs)
      .values({ deviceId, shareWatchlist, shareWatched, shareCurrentlyWatching })
      .onConflictDoUpdate({
        target: friendSharingPrefs.deviceId,
        set: { shareWatchlist, shareWatched, shareCurrentlyWatching, updatedAt: new Date() },
      });

    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to save prefs" });
  }
});

export default router;
