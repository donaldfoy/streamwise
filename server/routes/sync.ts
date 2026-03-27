import { Router } from "express";
import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { syncProfiles, syncDevices } from "@shared/schema";
import { createRequireLinkedDevice } from "../middleware/requireLinkedDevice";

const router = Router();
const requireLinkedDevice = createRequireLinkedDevice(db, syncDevices);

function generateSyncCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

router.post("/api/sync/enable", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.body;
    if (!deviceId) return res.status(400).json({ error: "Device ID required" });

    const existingDevice = await db.select().from(syncDevices)
      .where(eq(syncDevices.deviceId, deviceId)).limit(1);

    if (existingDevice.length > 0) {
      return res.json({ syncCode: existingDevice[0].syncCode });
    }

    let syncCode = generateSyncCode();
    let attempts = 0;
    while (attempts < 5) {
      const existing = await db.select().from(syncProfiles)
        .where(eq(syncProfiles.syncCode, syncCode)).limit(1);
      if (existing.length === 0) break;
      syncCode = generateSyncCode();
      attempts++;
    }

    await db.insert(syncProfiles).values({
      syncCode,
      data: "{}",
    });

    await db.insert(syncDevices).values({
      syncCode,
      deviceId,
    });

    res.json({ syncCode });
  } catch {
    res.status(500).json({ error: "Failed to enable sync" });
  }
});

router.post("/api/sync/link", async (req: Request, res: Response) => {
  try {
    const { syncCode, deviceId } = req.body;
    if (!syncCode || !deviceId) return res.status(400).json({ error: "Missing fields" });

    const profile = await db.select().from(syncProfiles)
      .where(eq(syncProfiles.syncCode, syncCode.toUpperCase())).limit(1);

    if (profile.length === 0) {
      return res.status(404).json({ error: "Invalid sync code" });
    }

    const existingLink = await db.select().from(syncDevices)
      .where(eq(syncDevices.deviceId, deviceId)).limit(1);

    if (existingLink.length > 0 && existingLink[0].syncCode !== syncCode.toUpperCase()) {
      await db.delete(syncDevices).where(eq(syncDevices.deviceId, deviceId));
    }

    await db.insert(syncDevices).values({
      syncCode: syncCode.toUpperCase(),
      deviceId,
    }).onConflictDoNothing();

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to link device" });
  }
});

router.post("/api/sync/push", requireLinkedDevice, async (req: Request, res: Response) => {
  try {
    const { syncCode } = req.syncContext!;
    const { data } = req.body;
    if (!data) return res.status(400).json({ error: "Missing fields" });

    await db.update(syncProfiles).set({
      data: JSON.stringify(data),
      updatedAt: new Date(),
    }).where(eq(syncProfiles.syncCode, syncCode));

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to push data" });
  }
});

router.get("/api/sync/pull", requireLinkedDevice, async (req: Request, res: Response) => {
  try {
    const { syncCode } = req.syncContext!;

    const [profile] = await db.select().from(syncProfiles)
      .where(eq(syncProfiles.syncCode, syncCode)).limit(1);

    if (!profile) return res.status(404).json({ error: "Profile not found" });

    let data: Record<string, string> = {};
    try { data = JSON.parse(profile.data); } catch {}

    res.json({ data, updatedAt: profile.updatedAt });
  } catch {
    res.status(500).json({ error: "Failed to pull data" });
  }
});

router.get("/api/sync/devices", requireLinkedDevice, async (req: Request, res: Response) => {
  try {
    const { syncCode } = req.syncContext!;

    const devices = await db.select({
      deviceId: syncDevices.deviceId,
      deviceName: syncDevices.deviceName,
      linkedAt: syncDevices.linkedAt,
    }).from(syncDevices)
      .where(eq(syncDevices.syncCode, syncCode));

    res.json({ devices });
  } catch {
    res.json({ devices: [] });
  }
});

router.post("/api/sync/disable", async (req: Request, res: Response) => {
  try {
    const { deviceId } = req.body;
    if (!deviceId) return res.status(400).json({ error: "Device ID required" });

    await db.delete(syncDevices).where(eq(syncDevices.deviceId, deviceId));
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: "Failed to disable sync" });
  }
});

export default router;
