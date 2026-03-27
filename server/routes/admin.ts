import { Router } from "express";
import type { Request, Response } from "express";
import { eq, desc, count } from "drizzle-orm";
import * as crypto from "node:crypto";
import { db } from "../db";
import { referralCampaigns, referrals } from "@shared/schema";

const router = Router();

const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || "").trim();
const adminTokens = new Set<string>();

export function requireAdmin(req: Request, res: Response, next: Function) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith("Bearer ") || !adminTokens.has(auth.slice(7))) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

router.post("/api/admin/login", (req: Request, res: Response) => {
  const { password } = req.body;
  if (!ADMIN_PASSWORD || (password || "").trim() !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Invalid password" });
  }
  const token = crypto.randomBytes(32).toString("hex");
  adminTokens.add(token);
  res.json({ token });
});

router.get("/api/admin/campaigns", requireAdmin, async (_req: Request, res: Response) => {
  try {
    const campaigns = await db.select().from(referralCampaigns).orderBy(desc(referralCampaigns.createdAt));
    const withCounts = await Promise.all(campaigns.map(async (c) => {
      const [result] = await db.select({ count: count() }).from(referrals).where(eq(referrals.campaignId, c.id));
      return { ...c, entryCount: result?.count || 0 };
    }));
    res.json(withCounts);
  } catch {
    res.status(500).json({ error: "Failed to load campaigns" });
  }
});

router.post("/api/admin/campaigns", requireAdmin, async (req: Request, res: Response) => {
  try {
    const { name, prizeDescription, startDate, endDate } = req.body;
    if (!name || !prizeDescription || !startDate || !endDate) {
      return res.status(400).json({ error: "All fields required" });
    }
    const [campaign] = await db.insert(referralCampaigns).values({
      name,
      prizeDescription,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      status: "draft",
    }).returning();
    res.json(campaign);
  } catch {
    res.status(500).json({ error: "Failed to create campaign" });
  }
});

router.patch("/api/admin/campaigns/:id/status", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const { status } = req.body;
    if (!["draft", "active", "ended", "drawn"].includes(status)) {
      return res.status(400).json({ error: "Invalid status" });
    }
    await db.update(referralCampaigns).set({ status }).where(eq(referralCampaigns.id, id));
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to update status" });
  }
});

router.delete("/api/admin/campaigns/:id", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    await db.delete(referrals).where(eq(referrals.campaignId, id));
    await db.delete(referralCampaigns).where(eq(referralCampaigns.id, id));
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to delete campaign" });
  }
});

router.get("/api/admin/campaigns/:id/entries", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const allReferrals = await db.select().from(referrals)
      .where(eq(referrals.campaignId, id))
      .orderBy(desc(referrals.createdAt));

    const entryMap = new Map<string, { deviceId: string; name: string | null; entries: number }>();
    for (const r of allReferrals) {
      const existing = entryMap.get(r.referrerDeviceId);
      if (existing) {
        existing.entries++;
      } else {
        entryMap.set(r.referrerDeviceId, { deviceId: r.referrerDeviceId, name: r.referrerName, entries: 1 });
      }
      if (!entryMap.has(r.refereeDeviceId)) {
        entryMap.set(r.refereeDeviceId, { deviceId: r.refereeDeviceId, name: r.refereeName, entries: 1 });
      }
    }

    const leaderboard = Array.from(entryMap.values()).sort((a, b) => b.entries - a.entries);
    const uniqueReferrers = new Set(allReferrals.map(r => r.referrerDeviceId)).size;
    const uniqueReferees = new Set(allReferrals.map(r => r.refereeDeviceId)).size;

    res.json({
      totalReferrals: allReferrals.length,
      totalEntries: leaderboard.reduce((sum, e) => sum + e.entries, 0),
      uniqueReferrers,
      uniqueReferees,
      leaderboard,
      referrals: allReferrals,
    });
  } catch {
    res.status(500).json({ error: "Failed to load entries" });
  }
});

router.post("/api/admin/campaigns/:id/draw", requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = parseInt(req.params.id);
    const allReferrals = await db.select().from(referrals).where(eq(referrals.campaignId, id));
    if (!allReferrals.length) {
      return res.json({ error: "No entries to draw from" });
    }

    const entryMap = new Map<string, { deviceId: string; name: string | null; entries: number }>();
    for (const r of allReferrals) {
      const existing = entryMap.get(r.referrerDeviceId);
      if (existing) {
        existing.entries++;
      } else {
        entryMap.set(r.referrerDeviceId, { deviceId: r.referrerDeviceId, name: r.referrerName, entries: 1 });
      }
      if (!entryMap.has(r.refereeDeviceId)) {
        entryMap.set(r.refereeDeviceId, { deviceId: r.refereeDeviceId, name: r.refereeName, entries: 1 });
      }
    }

    const weightedPool: { deviceId: string; name: string | null }[] = [];
    for (const entry of entryMap.values()) {
      for (let i = 0; i < entry.entries; i++) {
        weightedPool.push({ deviceId: entry.deviceId, name: entry.name });
      }
    }

    const winnerIdx = Math.floor(Math.random() * weightedPool.length);
    const winner = weightedPool[winnerIdx];
    const winnerEntry = entryMap.get(winner.deviceId)!;

    await db.update(referralCampaigns).set({
      status: "drawn",
      winnerDeviceId: winner.deviceId,
      winnerName: winner.name || winner.deviceId,
    }).where(eq(referralCampaigns.id, id));

    res.json({ winner: { deviceId: winner.deviceId, name: winner.name, entries: winnerEntry.entries } });
  } catch {
    res.status(500).json({ error: "Failed to draw winner" });
  }
});

export default router;
