import { Router, type Request, type Response } from "express";
import * as fs from "fs";
import * as path from "path";
import { db } from "../db";
import { friendInvites } from "../../shared/schema";
import { eq } from "drizzle-orm";

const router = Router();

// Branded OG image (SVG) — served as a static asset
router.get("/og-invite.png", (_req: Request, res: Response) => {
  const svg = `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0D1117"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#818CF8"/>
    </linearGradient>
    <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="60" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bg)"/>

  <!-- Ambient glow -->
  <circle cx="1000" cy="120" r="280" fill="#6366F1" opacity="0.12" filter="url(#glow)"/>
  <circle cx="200" cy="520" r="200" fill="#818CF8" opacity="0.06" filter="url(#glow)"/>

  <!-- Border -->
  <rect x="1" y="1" width="1198" height="628" rx="0" fill="none" stroke="#6366F1" stroke-width="2" opacity="0.25"/>

  <!-- Brand row -->
  <rect x="64" y="64" width="48" height="48" rx="14" fill="#6366F1" opacity="0.3"/>
  <rect x="64" y="64" width="48" height="48" rx="14" fill="none" stroke="#6366F1" stroke-opacity="0.6" stroke-width="1"/>
  <text x="88" y="96" fill="#818CF8" font-size="24" text-anchor="middle" font-family="system-ui">&#9654;</text>
  <text x="128" y="98" fill="#818CF8" font-size="22" font-family="system-ui, -apple-system, sans-serif" font-weight="700" letter-spacing="0.5">StreamWise</text>

  <!-- Main headline -->
  <text x="64" y="220" fill="#FFFFFF" font-size="72" font-family="system-ui, -apple-system, sans-serif" font-weight="700" letter-spacing="-2">Join me on StreamWise</text>

  <!-- Subhead -->
  <text x="64" y="290" fill="#8E8E9E" font-size="30" font-family="system-ui, -apple-system, sans-serif">Let&#39;s share what we&#39;re watching</text>

  <!-- Divider -->
  <rect x="64" y="340" width="1072" height="1" fill="#2A2A3E"/>

  <!-- Features row -->
  <text x="64" y="410" fill="#5C5C6E" font-size="22" font-family="system-ui, -apple-system, sans-serif">&#9654;  Watchlists</text>
  <text x="280" y="410" fill="#5C5C6E" font-size="22" font-family="system-ui, -apple-system, sans-serif">&#11088;  Ratings</text>
  <text x="460" y="410" fill="#5C5C6E" font-size="22" font-family="system-ui, -apple-system, sans-serif">&#127909;  What you're watching</text>

  <!-- CTA pill -->
  <rect x="64" y="460" width="320" height="64" rx="16" fill="url(#accent)" opacity="0.9"/>
  <text x="224" y="500" fill="#FFFFFF" font-size="22" font-family="system-ui, -apple-system, sans-serif" font-weight="700" text-anchor="middle">Accept Invite</text>

  <!-- StreamWise logo bottom right -->
  <text x="1136" y="590" fill="#2A2A3E" font-size="16" font-family="system-ui, -apple-system, sans-serif" text-anchor="end" letter-spacing="1">streamwise.live</text>
</svg>`;

  res.setHeader("Content-Type", "image/svg+xml");
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.send(svg);
});

// Invite landing page — deep links into the app
router.get("/friends/invite/:code", async (req: Request, res: Response) => {
  const code = req.params.code?.toUpperCase();

  const forwardedProto = req.header("x-forwarded-proto") || req.protocol || "https";
  const forwardedHost = req.header("x-forwarded-host") || req.get("host") || "streamwise.live";
  const baseUrl = `${forwardedProto}://${forwardedHost}`;

  let displayName = "Your friend";
  try {
    const invite = await db.select().from(friendInvites).where(eq(friendInvites.code, code)).limit(1);
    if (invite.length > 0 && invite[0].displayName) {
      displayName = invite[0].displayName;
    }
  } catch {}

  const templatePath = path.resolve(process.cwd(), "server", "templates", "invite-page.html");
  let html = fs.readFileSync(templatePath, "utf-8");

  html = html
    .replace(/INVITE_CODE/g, code)
    .replace(/INVITER_NAME/g, displayName)
    .replace(/BASE_URL/g, baseUrl);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(html);
});

export default router;
