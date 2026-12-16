import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400');
  const { id = '', title = '', year = '', mediaType = 'movie' } = req.query as Record<string, string>;
  const TMDB_KEY = process.env.TMDB_API_KEY;

  if (!title.trim() && !id.trim()) {
    return res.status(400).json({ error: 'Título o ID requerido' });
  }

  // 1. Intentar obtener reseñas de usuarios desde TMDB (en español y luego en inglés)
  if (TMDB_KEY && id.trim()) {
    for (const lang of ['es-MX', 'en-US']) {
      try {
        const tmdbUrl = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}/reviews?api_key=${TMDB_KEY}&language=${lang}&page=1`;
        const r = await fetch(tmdbUrl);
        if (r.ok) {
          const data = await r.json();
          const valid = (data.results || []).find((rev: any) => rev.content && rev.content.trim().length > 40);
          if (valid) {
            const clean = valid.content.replace(/<[^>]*>?/gm, '').replace(/\r?\n|\r/g, ' ').trim();
            const snippet = clean.length > 340 ? `${clean.slice(0, 337)}...` : clean;
            const rating = valid.author_details?.rating;
            return res.status(200).json({
              highlight: {
                source: rating ? `Comunidad TMDB · ★ ${rating}/10` : 'Comunidad TMDB',
                author: valid.author || 'Espectador',
                upvotes: rating ? rating * 10 : 10,
                headline: `Opinión de ${valid.author || 'un espectador'}`,
                quote: snippet,
                permalink: valid.url || `https://www.themoviedb.org/${mediaType}/${id}/reviews`,
              },
            });
          }
        }
      } catch {}
    }
  }

  // 2. Respaldo: Buscar discusiones en Reddit vía PullPush (mirror público que no bloquea IPs de Vercel)
  try {
    const sub = mediaType === 'tv' ? 'television' : 'movies';
    const q = encodeURIComponent(title.trim());
    const mirrorUrl = `https://api.pullpush.io/reddit/search/submission/?subreddit=${sub}&q=${q}&sort=desc&sort_type=score&size=3`;
    const r = await fetch(mirrorUrl);
    if (r.ok) {
      const json = await r.json();
      const posts = json?.data || [];
      const best = posts.find((p: any) => p.title && p.title.toLowerCase().includes(title.trim().toLowerCase()));
      if (best) {
        const rawText: string = (best.selftext && best.selftext !== '[removed]' && best.selftext !== '[deleted]')
          ? best.selftext.trim()
          : best.title;
        const snippet = rawText.length > 320 ? `${rawText.slice(0, 317)}...` : rawText;
        return res.status(200).json({
          highlight: {
            source: `r/${sub}`,
            author: `u/${best.author || 'redditor'}`,
            upvotes: best.score || 1,
            headline: best.title,
            quote: snippet,
            permalink: best.permalink ? `https://www.reddit.com${best.permalink}` : `https://www.reddit.com/r/${sub}/search/?q=${q}`,
          },
        });
      }
    }
  } catch {}

  return res.status(200).json({ highlight: null });
}