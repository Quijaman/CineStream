import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
  const { id = '', title = '', year = '', mediaType = 'movie' } = req.query as Record<string, string>;
  const TMDB_KEY = process.env.TMDB_API_KEY;

  if (!title.trim() && !id.trim()) {
    return res.status(400).json({ error: 'Título o ID requerido' });
  }

  // 1. Reseñas de usuarios en TMDB (es-MX y en-US)
  if (TMDB_KEY && id.trim()) {
    for (const lang of ['es-MX', 'en-US']) {
      try {
        const tmdbUrl = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}/reviews?api_key=${TMDB_KEY}&language=${lang}&page=1`;
        const r = await fetch(tmdbUrl);
        if (r.ok) {
          const data = await r.json();
          const valid = (data.results || []).find((rev: any) => rev.content && rev.content.trim().length > 25);
          if (valid) {
            const clean = valid.content.replace(/<[^>]*>?/gm, '').replace(/\r?\n|\r/g, ' ').trim();
            const snippet = clean.length > 340 ? `${clean.slice(0, 337)}...` : clean;
            const rating = valid.author_details?.rating;
            return res.status(200).json({
              highlight: {
                source: rating ? `Comunidad TMDB · ★ ${rating}/10` : 'Comunidad TMDB',
                author: valid.author || 'Espectador',
                upvotes: rating ? Math.round(rating * 10) : 10,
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

  // 2. Respaldo: PullPush Reddit API (primero en subreddit específico, luego búsqueda general con año)
  const cleanTitle = title.trim();
  const sub = mediaType === 'tv' ? 'television' : 'movies';
  const queries = [
    `https://api.pullpush.io/reddit/search/submission/?subreddit=${sub}&q=${encodeURIComponent(cleanTitle)}&sort=desc&sort_type=score&size=5`,
    `https://api.pullpush.io/reddit/search/submission/?q=${encodeURIComponent(`${cleanTitle} ${year}`.trim())}&sort=desc&sort_type=score&size=5`,
  ];

  for (const url of queries) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        const json = await r.json();
        const posts = json?.data || [];
        const best = posts.find((p: any) => p.title && p.title.length > 10);
        if (best) {
          const rawText: string = (best.selftext && best.selftext !== '[removed]' && best.selftext !== '[deleted]' && best.selftext.trim().length > 20)
            ? best.selftext.trim()
            : best.title;
          const snippet = rawText.length > 320 ? `${rawText.slice(0, 317)}...` : rawText;
          return res.status(200).json({
            highlight: {
              source: `r/${best.subreddit || sub}`,
              author: `u/${best.author || 'redditor'}`,
              upvotes: best.score || 1,
              headline: best.title,
              quote: snippet,
              permalink: best.permalink ? `https://www.reddit.com${best.permalink}` : `https://www.reddit.com/search/?q=${encodeURIComponent(cleanTitle)}`,
            },
          });
        }
      }
    } catch {}
  }

  return res.status(200).json({ highlight: null });
}