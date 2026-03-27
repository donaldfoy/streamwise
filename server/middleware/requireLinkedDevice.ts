import type { Request, Response, NextFunction } from "express";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { eq, and } from "drizzle-orm";
import type { syncDevices as SyncDevicesTable } from "@shared/schema";

/**
 * This middleware ensures that only devices explicitly linked to a syncCode
 * can access sync endpoints. This prevents unauthorized clients from reading
 * or modifying synced user data if they obtain a syncCode.
 */

declare global {
  namespace Express {
    interface Request {
      syncContext?: { syncCode: string; deviceId: string };
    }
  }
}

export function createRequireLinkedDevice(
  db: NodePgDatabase<any>,
  syncDevices: typeof SyncDevicesTable,
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const syncCode =
      (req.body?.syncCode as string | undefined) ||
      (req.query?.syncCode as string | undefined);
    const deviceId =
      (req.body?.deviceId as string | undefined) ||
      (req.query?.deviceId as string | undefined);

    if (!syncCode || !deviceId) {
      return res.status(400).json({ error: "syncCode and deviceId are required" });
    }

    const link = await db
      .select()
      .from(syncDevices)
      .where(and(eq(syncDevices.syncCode, syncCode), eq(syncDevices.deviceId, deviceId)))
      .limit(1);

    if (link.length === 0) {
      return res.status(403).json({ error: "Device not linked" });
    }

    req.syncContext = { syncCode, deviceId };
    next();
  };
}
