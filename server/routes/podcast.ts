import { Router, Request, Response } from "express";

const router = Router();

function extractTag(xml: string, tag: string): string {
  const patterns = [
    new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>`, "i"),
    new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"),
  ];
  for (const re of patterns) {
    const m = xml.match(re);
    if (m && m[1].trim()) return m[1].trim();
  }
  return "";
}

function stripHtml(str: string): string {
  return str.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

router.get("/api/podcast-info", async (req: Request, res: Response) => {
  const id = req.query.id as string;
  if (!id) return res.status(400).json({ error: "Missing id" });

  try {
    const lookupRes = await fetch(
      `https://itunes.apple.com/lookup?id=${id}&entity=podcast&limit=1`
    );
    const lookupData = await lookupRes.json();
    const podcast = (lookupData.results || [])[0];
    if (!podcast) return res.status(404).json({ error: "Podcast not found" });

    const feedUrl: string = podcast.feedUrl || "";
    let description = "";

    if (feedUrl) {
      try {
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), 8000);
        const rssRes = await fetch(feedUrl, {
          signal: ctrl.signal,
          headers: { "User-Agent": "StreamWise/1.0" },
        });
        clearTimeout(timeout);
        const xml = await rssRes.text();

        description =
          extractTag(xml, "itunes:summary") ||
          extractTag(xml, "description") ||
          extractTag(xml, "itunes:subtitle") ||
          "";

        description = stripHtml(description);
      } catch (_rssErr) {
        // RSS fetch failed — fall through to no description
      }
    }

    return res.json({
      description,
      feedUrl,
      website: podcast.collectionViewUrl || "",
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch podcast info" });
  }
});

export default router;
