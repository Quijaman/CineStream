import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const title = String(req.query.title || '').trim();
  const originalTitle = String(req.query.originalTitle || '').trim();
  const mediaType = req.query.mediaType === 'tv' ? 'tv' : 'movie';
  const year = req.query.year ? String(req.query.year).slice(0, 4) : '';
  const appleToken = (process.env.VITE_APPLE_AFFILIATE_TOKEN || process.env.APPLE_AFFILIATE_TOKEN || '').trim();

  if (!title && !originalTitle) {
    return res.status(200).json({ ok: true, actions: [] });
  }

  const actions: Array<{ platform: string; label: string; url: string; badge: string }> = [];

  // Apple TV MX: buscar coincidencia exacta en iTunes Search API (solo películas por entidad movie)
  if (mediaType === 'movie') {
    try {
      const term = encodeURIComponent(originalTitle || title);
      const r = await fetch(`https://itunes.apple.com/search?term=${term}&country=mx&media=movie&entity=movie&limit=5`);
      if (r.ok) {
        const data = await r.json() as { results?: Array<{ trackName?: string; trackViewUrl?: string; releaseDate?: string }> };
        const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
        const targets = [norm(title), norm(originalTitle)].filter(Boolean);

        const match = (data.results || []).find((item) => {
          if (!item.trackName || !item.trackViewUrl) return false;
          const itemNorm = norm(item.trackName);
          const nameMatches = targets.includes(itemNorm);
          if (!nameMatches) return false;
          if (year && item.releaseDate) {
            const itemYear = item.releaseDate.slice(0, 4);
            return Math.abs(Number(itemYear) - Number(year)) <= 1;
          }
          return true;
        });

        if (match?.trackViewUrl) {
          const sep = match.trackViewUrl.includes('?') ? '&' : '?';
          const url = appleToken
            ? `${match.trackViewUrl}${sep}at=${encodeURIComponent(appleToken)}`
            : match.trackViewUrl;
          actions.push({
            platform: 'Apple TV MX',
            label: 'Ver o rentar en Apple TV',
            url,
            badge: '4K / Directo',
          });
        }
      }
    } catch {}
  }

  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  return res.status(200).json({ ok: true, actions });
}
