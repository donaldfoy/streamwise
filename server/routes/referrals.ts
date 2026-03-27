import { Router } from "express";
import type { Request, Response } from "express";
import { eq, and, desc, sql, count } from "drizzle-orm";
import { db } from "../db";
import { referralCampaigns, referrals } from "@shared/schema";

const router = Router();

router.get("/api/referral/active", async (_req: Request, res: Response) => {
  try {
    const [campaign] = await db.select().from(referralCampaigns)
      .where(eq(referralCampaigns.status, "active"))
      .orderBy(desc(referralCampaigns.startDate))
      .limit(1);
    if (!campaign) {
      return res.json({ campaign: null });
    }
    const [result] = await db.select({ count: count() }).from(referrals)
      .where(eq(referrals.campaignId, campaign.id));
    res.json({
      campaign: {
        id: campaign.id,
        name: campaign.name,
        prizeDescription: campaign.prizeDescription,
        startDate: campaign.startDate,
        endDate: campaign.endDate,
        entryCount: result?.count || 0,
      }
    });
  } catch {
    res.json({ campaign: null });
  }
});

router.post("/api/referral/claim", async (req: Request, res: Response) => {
  try {
    const { referralCode, refereeDeviceId, refereeName } = req.body;
    if (!referralCode || !refereeDeviceId) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    const [campaign] = await db.select().from(referralCampaigns)
      .where(eq(referralCampaigns.status, "active"))
      .limit(1);
    if (!campaign) {
      return res.status(404).json({ error: "No active campaign" });
    }

    const existingRef = await db.select().from(referrals)
      .where(and(
        eq(referrals.campaignId, campaign.id),
        eq(referrals.referralCode, referralCode)
      )).limit(1);

    let referrerDeviceId: string;
    let referrerName: string | null = null;

    if (existingRef.length > 0) {
      referrerDeviceId = existingRef[0].referrerDeviceId;
      referrerName = existingRef[0].referrerName;
    } else {
      return res.status(404).json({ error: "Invalid referral code" });
    }

    if (referrerDeviceId === refereeDeviceId) {
      return res.status(400).json({ error: "Cannot refer yourself" });
    }

    const alreadyClaimed = await db.select().from(referrals)
      .where(and(
        eq(referrals.campaignId, campaign.id),
        eq(referrals.refereeDeviceId, refereeDeviceId)
      )).limit(1);

    if (alreadyClaimed.length > 0) {
      return res.status(409).json({ error: "Already claimed a referral for this campaign" });
    }

    await db.insert(referrals).values({
      campaignId: campaign.id,
      referrerDeviceId,
      referrerName,
      refereeDeviceId,
      refereeName: refereeName || null,
      referralCode,
    });

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to claim referral" });
  }
});

router.post("/api/referral/register", async (req: Request, res: Response) => {
  try {
    const { deviceId, displayName } = req.body;
    if (!deviceId) {
      return res.status(400).json({ error: "Device ID required" });
    }

    const [campaign] = await db.select().from(referralCampaigns)
      .where(eq(referralCampaigns.status, "active"))
      .limit(1);
    if (!campaign) {
      return res.status(404).json({ error: "No active campaign" });
    }

    const existing = await db.select().from(referrals)
      .where(and(
        eq(referrals.campaignId, campaign.id),
        eq(referrals.referrerDeviceId, deviceId)
      )).limit(1);

    if (existing.length > 0) {
      return res.json({ code: existing[0].referralCode });
    }

    const code = deviceId.slice(0, 4).toUpperCase().replace(/[^A-Z0-9]/g, "X") +
      Math.random().toString(36).slice(2, 6).toUpperCase();

    await db.insert(referrals).values({
      campaignId: campaign.id,
      referrerDeviceId: deviceId,
      referrerName: displayName || null,
      refereeDeviceId: deviceId,
      refereeName: displayName || null,
      referralCode: code,
      verified: true,
    });

    res.json({ code });
  } catch {
    res.status(500).json({ error: "Failed to register" });
  }
});

router.get("/api/referral/entries/:deviceId", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.params;
    const [campaign] = await db.select().from(referralCampaigns)
      .where(eq(referralCampaigns.status, "active"))
      .limit(1);
    if (!campaign) {
      return res.json({ entries: 0, referrals: 0 });
    }

    const referred = await db.select().from(referrals)
      .where(and(
        eq(referrals.campaignId, campaign.id),
        eq(referrals.referrerDeviceId, deviceId)
      ));

    const othersReferred = referred.filter(r => r.refereeDeviceId !== deviceId);

    const wasReferred = await db.select({ count: count() }).from(referrals)
      .where(and(
        eq(referrals.campaignId, campaign.id),
        eq(referrals.refereeDeviceId, deviceId),
        sql`${referrals.referrerDeviceId} != ${deviceId}`
      ));

    const referralsMade = othersReferred.length;
    const wasReferredByOther = Number(wasReferred[0]?.count || 0) > 0;
    const totalEntries = referralsMade + (wasReferredByOther ? 1 : 0);

    res.json({ entries: totalEntries, referrals: referralsMade });
  } catch {
    res.json({ entries: 0, referrals: 0 });
  }
});

export default router;
