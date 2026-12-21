import type { VercelRequest, VercelResponse } from "@vercel/node";

function esc(s: string) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function toPosterUrl(d: any, origin: string): string {
  const raw = d?.poster || d?.poster_path || d?.posterPath || d?.backdrop || d?.backdrop_path || "";
  if (!raw) return `${origin}/logo.webp`;
  if (/^https?:\/\//i.test(raw)) return raw;
  const path = raw.startsWith("/") ? raw : `/${raw}`;
  return `https://image.tmdb.org/t/p/w780${path}`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const raw = String(req.query.media || req.query.id || "").trim();
  const match = raw.match(/^(movie|tv)[-_](\d+)$/i);
  const mediaType = (match?.[1] || (req.query.type === "tv" ? "tv" : "movie")).toLowerCase();
  const id = match?.[2] || raw.replace(/\D/g, "");

  const origin = "https://www.cinestream.com.mx";
  const shareUrl = id ? `${origin}/ficha/${mediaType}-${id}` : origin;
  const targetUrl = id ? `${origin}/?media=${mediaType}-${id}` : origin;

  let title = "CineStream";
  let description = "Catálogo, calificaciones y disponibilidad en streaming en México.";
  let image = `${origin}/logo.webp`;

  if (id) {
    try {
      const host = String(req.headers["x-forwarded-host"] || req.headers.host || "www.cinestream.com.mx");
      const proto = String(req.headers["x-forwarded-proto"] || "https");
      const base = host.includes("localhost") ? `http://${host}` : `${proto}://${host}`;
      const r = await fetch(`${base}/api/details?id=${encodeURIComponent(id)}&mediaType=${mediaType}`);
      if (r.ok) {
        const d = await r.json();
        const name = d.title || d.name || d.original_title || d.original_name;
        const year = String(d.release_date || d.first_air_date || d.year || "").slice(0, 4);
        if (name) title = `${name}${year ? ` (${year})` : ""} · CineStream`;
        if (d.overview) description = String(d.overview).replace(/\s+/g, " ").trim().slice(0, 190);
        image = toPosterUrl(d, origin);
      }
    } catch {
      // Fallback silencioso
    }
  }

  const ua = String(req.headers["user-agent"] || "");
  const isBot = /bot|crawler|spider|facebookexternalhit|twitterbot|slackbot|discordbot|whatsapp|telegram|linkedinbot/i.test(ua);

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");

  res.status(200).send(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta property="og:type" content="${mediaType === "tv" ? "video.tv_show" : "video.movie"}" />
  <meta property="og:site_name" content="CineStream" />
  <meta property="og:url" content="${esc(shareUrl)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="${esc(image)}" />
  <meta property="og:image:secure_url" content="${esc(image)}" />
  <meta property="og:image:alt" content="${esc(title)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="780" />
  <meta property="og:image:height" content="1170" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(image)}" />
  ${isBot ? "" : `<meta http-equiv="refresh" content="0;url=${esc(targetUrl)}" />`}
</head>
<body>
  <script>${isBot ? "" : `window.location.replace(${JSON.stringify(targetUrl)});`}</script>
  <a href="${esc(targetUrl)}">Abrir ficha en CineStream</a>
</body>
</html>`);
}
