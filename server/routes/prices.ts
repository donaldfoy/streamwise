import { Router } from "express";
import type { Request, Response } from "express";
import { getPrices } from "../services/priceService";

const router = Router();

router.get("/api/prices/:type/:tmdbId", async (req: Request, res: Response) => {
  try {
    const { type, tmdbId } = req.params;
    if (!["movie", "tv"].includes(type)) {
      return res.status(400).json({ error: "Invalid type. Must be movie or tv." });
    }
    const id = parseInt(tmdbId, 10);
    if (isNaN(id)) {
      return res.status(400).json({ error: "Invalid tmdbId." });
    }
    const data = await getPrices(type as "movie" | "tv", id);
    console.log(`[prices] ${type}/${id} → ${data.prices.length} results, lowestRent=${data.lowestRent?.price ?? "none"}`);
    res.json(data);
  } catch (err) {
    console.error(`[prices] error:`, err);
    res.status(500).json({ error: "Failed to fetch prices" });
  }
});

export default router;
