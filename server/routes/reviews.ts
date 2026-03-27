import { Router } from "express";
import type { Request, Response } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db } from "../db";
import { userReviews, insertReviewSchema, tasteProfiles } from "@shared/schema";

const router = Router();

router.get("/api/reviews/:mediaType/:mediaId", async (req: Request, res: Response) => {
  try {
    const { mediaType, mediaId } = req.params;
    if (!["movie", "tv"].includes(mediaType)) {
      return res.status(400).json({ error: "Invalid media type" });
    }
    const reviews = await db
      .select()
      .from(userReviews)
      .where(and(eq(userReviews.mediaType, mediaType), eq(userReviews.mediaId, parseInt(mediaId))))
      .orderBy(desc(userReviews.createdAt));
    res.json({ results: reviews });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch reviews" });
  }
});

router.post("/api/reviews", async (req: Request, res: Response) => {
  try {
    const parsed = insertReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid review data", details: parsed.error.issues });
    }
    const { mediaType, mediaId, deviceId, displayName, rating, content } = parsed.data;
    const [review] = await db
      .insert(userReviews)
      .values({ mediaType, mediaId, deviceId, displayName, rating: rating ?? null, content })
      .onConflictDoUpdate({
        target: [userReviews.mediaType, userReviews.mediaId, userReviews.deviceId],
        set: { displayName, rating: rating ?? null, content, updatedAt: new Date() },
      })
      .returning();
    res.json(review);
  } catch (err) {
    res.status(500).json({ error: "Failed to save review" });
  }
});

router.delete("/api/reviews/:id", async (req: Request, res: Response) => {
  try {
    const deviceId = req.headers["x-device-id"] as string;
    if (!deviceId) {
      return res.status(400).json({ error: "Device ID required" });
    }
    const [deleted] = await db
      .delete(userReviews)
      .where(and(eq(userReviews.id, parseInt(req.params.id)), eq(userReviews.deviceId, deviceId)))
      .returning();
    if (!deleted) {
      return res.status(404).json({ error: "Review not found or not owned by you" });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to delete review" });
  }
});

function generateTasteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

router.post("/api/matchmaker/profile", async (req: Request, res: Response) => {
  try {
    const { deviceId, displayName, ratings } = req.body;
    if (!deviceId || !displayName || !ratings || !Array.isArray(ratings)) {
      return res.status(400).json({ error: "deviceId, displayName, and ratings array required" });
    }

    const ratingsJson = JSON.stringify(ratings);

    const existing = await db
      .select()
      .from(tasteProfiles)
      .where(eq(tasteProfiles.deviceId, deviceId))
      .limit(1);

    if (existing.length > 0) {
      const [updated] = await db
        .update(tasteProfiles)
        .set({ displayName, ratings: ratingsJson, updatedAt: new Date() })
        .where(eq(tasteProfiles.deviceId, deviceId))
        .returning();
      return res.json({ code: updated.code, displayName: updated.displayName });
    }

    let code = generateTasteCode();
    let attempts = 0;
    while (attempts < 10) {
      const conflict = await db
        .select()
        .from(tasteProfiles)
        .where(eq(tasteProfiles.code, code))
        .limit(1);
      if (conflict.length === 0) break;
      code = generateTasteCode();
      attempts++;
    }

    const [profile] = await db
      .insert(tasteProfiles)
      .values({ code, deviceId, displayName, ratings: ratingsJson })
      .returning();
    res.json({ code: profile.code, displayName: profile.displayName });
  } catch (err) {
    res.status(500).json({ error: "Failed to save taste profile" });
  }
});

router.get("/api/matchmaker/profile/:deviceId", async (req: Request, res: Response) => {
  try {
    const [profile] = await db
      .select()
      .from(tasteProfiles)
      .where(eq(tasteProfiles.deviceId, req.params.deviceId))
      .limit(1);
    if (!profile) {
      return res.json({ profile: null });
    }
    res.json({ profile: { code: profile.code, displayName: profile.displayName } });
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch profile" });
  }
});

router.get("/api/matchmaker/compare/:code", async (req: Request, res: Response) => {
  try {
    const deviceId = req.headers["x-device-id"] as string;
    if (!deviceId) {
      return res.status(400).json({ error: "Device ID required in x-device-id header" });
    }

    const [friendProfile] = await db
      .select()
      .from(tasteProfiles)
      .where(eq(tasteProfiles.code, req.params.code.toUpperCase()))
      .limit(1);

    if (!friendProfile) {
      return res.status(404).json({ error: "No profile found with that code" });
    }

    if (friendProfile.deviceId === deviceId) {
      return res.status(400).json({ error: "That's your own code!" });
    }

    const [myProfile] = await db
      .select()
      .from(tasteProfiles)
      .where(eq(tasteProfiles.deviceId, deviceId))
      .limit(1);

    if (!myProfile) {
      return res.status(400).json({ error: "You need to create your profile first" });
    }

    const myRatings: { id: number; title: string; rating: number; mediaType: string; poster: string | null }[] = JSON.parse(myProfile.ratings);
    const friendRatings: typeof myRatings = JSON.parse(friendProfile.ratings);

    const friendMap = new Map(friendRatings.map((r) => [r.id, r]));
    const shared: {
      id: number;
      title: string;
      poster: string | null;
      mediaType: string;
      myRating: number;
      friendRating: number;
      diff: number;
    }[] = [];

    for (const mine of myRatings) {
      const theirs = friendMap.get(mine.id);
      if (theirs) {
        shared.push({
          id: mine.id,
          title: mine.title,
          poster: mine.poster,
          mediaType: mine.mediaType,
          myRating: mine.rating,
          friendRating: theirs.rating,
          diff: Math.abs(mine.rating - theirs.rating),
        });
      }
    }

    let matchPercent = 0;
    if (shared.length > 0) {
      const totalDiff = shared.reduce((sum, s) => sum + s.diff, 0);
      const maxDiff = shared.length * 9;
      matchPercent = Math.round(((maxDiff - totalDiff) / maxDiff) * 100);
    }

    const agreements = [...shared].sort((a, b) => a.diff - b.diff).slice(0, 5);
    const disagreements = [...shared].sort((a, b) => b.diff - a.diff).slice(0, 5);

    const friendOnlyIds = new Set(friendRatings.map((r) => r.id));
    myRatings.forEach((r) => friendOnlyIds.delete(r.id));
    const friendOnly = friendRatings
      .filter((r) => friendOnlyIds.has(r.id) && r.rating >= 7)
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 6);

    res.json({
      friendName: friendProfile.displayName,
      matchPercent,
      sharedCount: shared.length,
      myTotal: myRatings.length,
      friendTotal: friendRatings.length,
      agreements,
      disagreements,
      recommendations: friendOnly,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to compare profiles" });
  }
});

export default router;
