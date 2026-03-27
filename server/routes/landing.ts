import { Router } from "express";
import type { Request, Response } from "express";
import { tmdbFetch } from "../lib/tmdb";
import { escapeHtml } from "../lib/escape";

const router = Router();

router.get("/share/:type/:id", async (req: Request, res: Response) => {
  try {
    const { type, id } = req.params;
    if (!["movie", "tv"].includes(type)) {
      res.status(400).send("Invalid type");
      return;
    }
    const data = await tmdbFetch(`/${type}/${id}`, { append_to_response: "watch/providers" });
    const title = escapeHtml(data.title || data.name || "Untitled");
    const year = escapeHtml((data.release_date || data.first_air_date || "").slice(0, 4));
    const rating = data.vote_average ? data.vote_average.toFixed(1) : null;
    const overview = escapeHtml(data.overview || "");
    const posterUrl = data.poster_path ? `https://image.tmdb.org/t/p/w500${encodeURI(data.poster_path)}` : "";
    const backdropUrl = data.backdrop_path ? `https://image.tmdb.org/t/p/w1280${encodeURI(data.backdrop_path)}` : "";
    const genres = escapeHtml((data.genres || []).map((g: any) => g.name).join(", "));
    const runtime = type === "movie" && data.runtime ? `${Math.floor(data.runtime / 60)}h ${data.runtime % 60}m` : null;
    const seasons = type === "tv" && data.number_of_seasons ? `${data.number_of_seasons} Season${data.number_of_seasons > 1 ? "s" : ""}` : null;
    const tagline = escapeHtml(data.tagline || "");

    const providers = data["watch/providers"]?.results?.US;
    const flatrate = (providers?.flatrate || []).slice(0, 6);
    const rent = (providers?.rent || []).slice(0, 4);
    const buy = (providers?.buy || []).slice(0, 4);

    const deepLink = `streamwise://detail/${type}/${id}`;
    const watchlistDeepLink = `streamwise://detail/${type}/${id}?action=watchlist`;

    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}${year ? ` (${year})` : ""} — StreamWise</title>
  <meta property="og:title" content="${title}${year ? ` (${year})` : ""}">
  <meta property="og:description" content="${overview.slice(0, 200)}">
  ${posterUrl ? `<meta property="og:image" content="${posterUrl}">` : ""}
  <meta property="og:type" content="website">
  <meta name="apple-itunes-app" content="app-id=, app-argument=${deepLink}">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0A0A0F;
      color: #fff;
      min-height: 100vh;
    }
    .hero {
      position: relative;
      width: 100%;
      min-height: 320px;
      overflow: hidden;
    }
    .hero-bg {
      position: absolute;
      inset: 0;
      background-size: cover;
      background-position: center;
      filter: blur(2px) brightness(0.4);
    }
    .hero-content {
      position: relative;
      display: flex;
      gap: 20px;
      padding: 40px 20px 30px;
      max-width: 700px;
      margin: 0 auto;
      align-items: flex-end;
    }
    .poster {
      width: 140px;
      min-width: 140px;
      aspect-ratio: 2/3;
      border-radius: 12px;
      object-fit: cover;
      box-shadow: 0 8px 30px rgba(0,0,0,0.6);
    }
    .info { flex: 1; }
    .info h1 {
      font-size: 24px;
      font-weight: 700;
      line-height: 1.2;
      margin-bottom: 6px;
    }
    .info .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
      font-size: 14px;
      color: #B0B0C0;
      margin-bottom: 8px;
    }
    .info .meta .rating { color: #F59E0B; font-weight: 600; }
    .tagline {
      font-style: italic;
      color: #8E8EA0;
      font-size: 14px;
      margin-bottom: 10px;
    }
    .overview {
      font-size: 14px;
      color: #C0C0D0;
      line-height: 1.6;
      display: -webkit-box;
      -webkit-line-clamp: 4;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .actions {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 20px;
      max-width: 700px;
      margin: 0 auto;
    }
    .btn {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 14px 24px;
      border-radius: 12px;
      font-size: 16px;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      border: none;
      text-align: center;
    }
    .btn-primary {
      background: #6366F1;
      color: #fff;
    }
    .btn-secondary {
      background: #1C1C2E;
      color: #fff;
      border: 1px solid #2A2A3E;
    }
    .btn:active { opacity: 0.8; }
    .providers-section {
      padding: 0 20px 20px;
      max-width: 700px;
      margin: 0 auto;
    }
    .providers-title {
      font-size: 14px;
      font-weight: 600;
      color: #8E8EA0;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 10px;
    }
    .providers-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .provider-icon {
      width: 40px;
      height: 40px;
      border-radius: 8px;
      object-fit: cover;
    }
    .footer {
      text-align: center;
      padding: 30px 20px;
      color: #5C5C6E;
      font-size: 13px;
      border-top: 1px solid #2A2A3E;
      max-width: 700px;
      margin: 0 auto;
    }
  </style>
</head>
<body>
  <div class="hero">
    ${backdropUrl ? `<div class="hero-bg" style="background-image:url('${backdropUrl}')"></div>` : `<div class="hero-bg" style="background:#141420"></div>`}
    <div class="hero-content">
      ${posterUrl ? `<img class="poster" src="${posterUrl}" alt="${title}">` : ""}
      <div class="info">
        <h1>${title}</h1>
        <div class="meta">
          ${year ? `<span>${year}</span>` : ""}
          ${rating ? `<span class="rating">\u2B50 ${rating}/10</span>` : ""}
          ${runtime ? `<span>${runtime}</span>` : ""}
          ${seasons ? `<span>${seasons}</span>` : ""}
          <span style="text-transform:uppercase;font-size:11px;background:#1C1C2E;padding:2px 6px;border-radius:4px">${type === "movie" ? "Movie" : "TV"}</span>
        </div>
        ${tagline ? `<div class="tagline">"${tagline}"</div>` : ""}
        ${genres ? `<div style="font-size:13px;color:#8E8EA0;margin-bottom:8px">${genres}</div>` : ""}
        <div class="overview">${overview}</div>
      </div>
    </div>
  </div>

  ${flatrate.length || rent.length || buy.length ? `
  <div class="providers-section">
    ${flatrate.length ? `
      <div class="providers-title">Stream</div>
      <div class="providers-row">
        ${flatrate.map((p: any) => `<img class="provider-icon" src="https://image.tmdb.org/t/p/w92${encodeURI(p.logo_path)}" alt="${escapeHtml(p.provider_name || "")}" title="${escapeHtml(p.provider_name || "")}">`).join("")}
      </div>
    ` : ""}
    ${rent.length ? `
      <div class="providers-title">Rent</div>
      <div class="providers-row">
        ${rent.map((p: any) => `<img class="provider-icon" src="https://image.tmdb.org/t/p/w92${encodeURI(p.logo_path)}" alt="${escapeHtml(p.provider_name || "")}" title="${escapeHtml(p.provider_name || "")}">`).join("")}
      </div>
    ` : ""}
    ${buy.length ? `
      <div class="providers-title">Buy</div>
      <div class="providers-row">
        ${buy.map((p: any) => `<img class="provider-icon" src="https://image.tmdb.org/t/p/w92${encodeURI(p.logo_path)}" alt="${escapeHtml(p.provider_name || "")}" title="${escapeHtml(p.provider_name || "")}">`).join("")}
      </div>
    ` : ""}
  </div>
  ` : ""}

  <div class="actions">
    <a class="btn btn-primary" href="${deepLink}" id="openBtn">Open in StreamWise</a>
    <a class="btn btn-secondary" href="${watchlistDeepLink}" id="watchlistBtn">\u2795 Add to My Watchlist</a>
  </div>

  <div class="footer">
    Shared from StreamWise — Find what to watch and where to stream it
  </div>

  <script>
    document.getElementById('openBtn').addEventListener('click', function(e) {
      e.preventDefault();
      var deepLink = this.href;
      window.location.href = deepLink;
    });
    document.getElementById('watchlistBtn').addEventListener('click', function(e) {
      e.preventDefault();
      var deepLink = this.href;
      window.location.href = deepLink;
    });
  </script>
</body>
</html>`);
  } catch (err) {
    res.status(500).json({ error: "Failed to generate share page" });
  }
});

router.get("/api/share/watchlist", async (req: Request, res: Response) => {
  try {
    const items = req.query.items as string;
    if (!items) {
      res.status(400).json({ error: "Missing items parameter" });
      return;
    }
    const entries = items.split(",").slice(0, 50).map((entry) => {
      const [type, id] = entry.split(":");
      return { type, id };
    }).filter((e) => e.type && e.id);

    const details = await Promise.all(
      entries.map(async ({ type, id }) => {
        try {
          const data = await tmdbFetch(`/${type}/${id}`);
          return {
            id: data.id,
            title: data.title || data.name,
            poster_path: data.poster_path,
            vote_average: data.vote_average,
            release_date: data.release_date || data.first_air_date,
            overview: data.overview,
            type,
          };
        } catch {
          return null;
        }
      })
    );

    const validItems = details.filter(Boolean);

    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>StreamWise Watchlist</title>
  <meta property="og:title" content="Check out my StreamWise watchlist!">
  <meta property="og:description" content="${validItems.length} titles saved to watch">
  ${validItems[0]?.poster_path ? `<meta property="og:image" content="https://image.tmdb.org/t/p/w500${validItems[0].poster_path}">` : ""}
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0A0A0F;
      color: #fff;
      min-height: 100vh;
    }
    .header {
      text-align: center;
      padding: 40px 20px 24px;
      border-bottom: 1px solid #2A2A3E;
    }
    .logo {
      color: #6366F1;
      font-size: 28px;
      font-weight: 700;
      letter-spacing: -0.5px;
    }
    .subtitle {
      color: #8E8EA0;
      font-size: 14px;
      margin-top: 6px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 20px;
      padding: 24px 20px 60px;
      max-width: 900px;
      margin: 0 auto;
    }
    .card {
      text-decoration: none;
      color: inherit;
      position: relative;
    }
    .card-actions {
      display: flex;
      gap: 6px;
      margin-top: 8px;
    }
    .card-btn {
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      padding: 8px 4px;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 600;
      text-decoration: none;
      color: #fff;
      border: none;
      cursor: pointer;
    }
    .card-btn-open {
      background: #6366F1;
    }
    .card-btn-save {
      background: #1C1C2E;
      border: 1px solid #2A2A3E;
    }
    .card-btn:active { opacity: 0.8; }
    .poster {
      width: 100%;
      aspect-ratio: 2/3;
      border-radius: 10px;
      object-fit: cover;
      background: #141420;
    }
    .poster-placeholder {
      width: 100%;
      aspect-ratio: 2/3;
      border-radius: 10px;
      background: #141420;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #5C5C6E;
      font-size: 32px;
    }
    .card-title {
      font-size: 13px;
      font-weight: 600;
      margin-top: 8px;
      line-height: 1.3;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .card-meta {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 4px;
      font-size: 12px;
      color: #8E8EA0;
    }
    .rating { color: #F59E0B; }
    .badge {
      display: inline-block;
      font-size: 10px;
      padding: 2px 6px;
      border-radius: 4px;
      background: #1C1C2E;
      color: #8E8EA0;
      text-transform: uppercase;
    }
    .footer {
      text-align: center;
      padding: 30px 20px;
      color: #5C5C6E;
      font-size: 13px;
      border-top: 1px solid #2A2A3E;
    }
    .footer a { color: #6366F1; text-decoration: none; }
  </style>
</head>
<body>
  <div class="header">
    <div class="logo">StreamWise</div>
    <div class="subtitle">${validItems.length} title${validItems.length !== 1 ? "s" : ""} on this watchlist</div>
  </div>
  <div class="grid">
    ${validItems.map((item: any) => `
      <div class="card">
        ${item.poster_path
          ? `<img class="poster" src="https://image.tmdb.org/t/p/w342${encodeURI(item.poster_path)}" alt="${escapeHtml(item.title || "")}" loading="lazy">`
          : `<div class="poster-placeholder">\uD83C\uDFAC</div>`
        }
        <div class="card-title">${escapeHtml(item.title || "")}</div>
        <div class="card-meta">
          ${item.release_date ? `<span>${item.release_date.slice(0, 4)}</span>` : ""}
          ${item.vote_average ? `<span class="rating">\u2605 ${item.vote_average.toFixed(1)}</span>` : ""}
          <span class="badge">${item.type === "movie" ? "Movie" : "TV"}</span>
        </div>
        <div class="card-actions">
          <a class="card-btn card-btn-open" href="streamwise://detail/${item.type}/${item.id}">View</a>
          <a class="card-btn card-btn-save" href="streamwise://detail/${item.type}/${item.id}?action=watchlist">+ Save</a>
        </div>
      </div>
    `).join("")}
  </div>
  <div class="footer">
    Shared from <a href="/">StreamWise</a> — Find what to watch and where to stream it
  </div>
</body>
</html>`);
  } catch (err) {
    res.status(500).json({ error: "Failed to generate shared watchlist" });
  }
});

export default router;
