import type { VercelRequest, VercelResponse } from '@vercel/node';

interface SocialHighlight {
  source: string;
  author: string;
  upvotes: number;
  headline: string;
  quote: string;
  originalQuote?: string;
  translated?: boolean;
  permalink: string;
}

async function fetchWithStatus(
  url: string,
  timeoutMs = 4500,
  extraHeaders: Record<string, string> = {}
): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; CineStreamBot/1.0; +https://vercel.app)',
        ...extraHeaders,
      },
    });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, status: res.status, data: null };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch (err: any) {
    clearTimeout(timer);
    return { ok: false, status: 0, data: null, error: String(err?.message || err) };
  }
}

function cleanText(raw: string, maxLen = 340): string {
  const text = raw.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 3)}...` : text;
}

function isRelevantToTitle(text: string, title: string, mediaType: 'movie' | 'tv'): boolean {
  const normText = text.toLowerCase();
  const normTitle = title.toLowerCase().trim();
  if (!normTitle || !normText.includes(normTitle)) return false;

  if (normTitle.length < 7 || !normTitle.includes(' ')) {
    const mediaKeywords =
      mediaType === 'tv'
        ? ['series', 'serie', 'season', 'temporada', 'episode', 'episodio', 'show', 'tv', 'netflix', 'hbo', 'max', 'prime', 'disney', 'apple tv', 'watch', 'ver']
        : ['movie', 'film', 'película', 'pelicula', 'cinema', 'cine', 'director', 'actor', 'actress', 'trailer', 'watch', 'ver', 'review', 'reseña', 'rotten', 'imdb', 'letterboxd', 'oscar'];
    return mediaKeywords.some((kw) => normText.includes(kw));
  }

  return true;
}

async function translateToSpanish(text: string): Promise<{ text: string; translated: boolean }> {
  const clean = text.trim();
  if (!clean) return { text: clean, translated: false };

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=es&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetchWithStatus(url, 3000);
    if (!res.ok || !Array.isArray(res.data) || !Array.isArray(res.data[0])) {
      return { text: clean, translated: false };
    }

    const detectedLang = String(res.data[2] || '').toLowerCase();
    const translatedText = res.data[0]
      .map((part: any) => (Array.isArray(part) && typeof part[0] === 'string' ? part[0] : ''))
      .join('')
      .trim();

    if (!translatedText) {
      return { text: clean, translated: false };
    }

    const isDifferent = detectedLang !== 'es' && translatedText.toLowerCase() !== clean.toLowerCase();
    return {
      text: translatedText,
      translated: isDifferent,
    };
  } catch {
    return { text: clean, translated: false };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const q = (req.query || {}) as Record<string, string | string[]>;
    const id = String(Array.isArray(q.id) ? q.id[0] : q.id || '').trim();
    const title = String(Array.isArray(q.title) ? q.title[0] : q.title || '').trim();
    const year = String(Array.isArray(q.year) ? q.year[0] : q.year || '').trim();
    const mediaType = String(Array.isArray(q.mediaType) ? q.mediaType[0] : q.mediaType || 'movie') === 'tv' ? 'tv' : 'movie';
    const debug = String(Array.isArray(q.debug) ? q.debug[0] : q.debug || '') === '1';
    const TMDB_KEY = process.env.TMDB_API_KEY;
    const TRAKT_CLIENT_ID = process.env.TRAKT_CLIENT_ID;

    if (!debug) {
      res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
    }

    if (!title && !id) {
      return res.status(200).json({ highlight: null, highlights: [] });
    }

    const rawHighlights: SocialHighlight[] = [];

    // 1. Comunidad TMDB (reseñas directas por ID)
    if (TMDB_KEY && id) {
      for (const lang of ['es-MX', 'en-US']) {
        const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}/reviews?api_key=${encodeURIComponent(TMDB_KEY)}&language=${lang}&page=1`;
        const r = await fetchWithStatus(url);
        const reviews = Array.isArray(r.data?.results)
          ? r.data.results.filter((item: any) => typeof item?.content === 'string' && item.content.trim().length > 20).slice(0, 2)
          : [];
        if (reviews.length > 0) {
          for (const rev of reviews) {
            const rating = Number(rev?.author_details?.rating);
            rawHighlights.push({
              source: rating > 0 ? `Comunidad TMDB · ★ ${rating}/10` : 'Comunidad TMDB',
              author: String(rev.author || 'Espectador'),
              upvotes: rating > 0 ? Math.round(rating * 10) : 10,
              headline: `Reseña de ${String(rev.author || 'un espectador')}`,
              quote: cleanText(rev.content, 340),
              permalink: String(rev.url || `https://www.themoviedb.org/${mediaType}/${id}/reviews`),
            });
          }
          break;
        }
      }
    }

    // 2. Trakt.tv (100% gratuito con TRAKT_CLIENT_ID, buscando por TMDB ID)
    if (TRAKT_CLIENT_ID && id) {
      const traktHeaders = {
        'Content-Type': 'application/json',
        'trakt-api-version': '2',
        'trakt-api-key': TRAKT_CLIENT_ID,
      };
      const traktType = mediaType === 'tv' ? 'show' : 'movie';
      const searchUrl = `https://api.trakt.tv/search/tmdb/${encodeURIComponent(id)}?type=${traktType}`;
      const sRes = await fetchWithStatus(searchUrl, 4000, traktHeaders);
      const hit = Array.isArray(sRes.data) ? sRes.data[0] : null;
      const slug = hit?.[traktType]?.ids?.slug;

      if (slug) {
        const pluralType = mediaType === 'tv' ? 'shows' : 'movies';
        const commentsUrl = `https://api.trakt.tv/${pluralType}/${encodeURIComponent(slug)}/comments/likes?limit=5`;
        const cRes = await fetchWithStatus(commentsUrl, 4000, traktHeaders);
        const comments = Array.isArray(cRes.data) ? cRes.data : [];
        const validComment = comments.find(
          (c: any) => !c?.spoiler && typeof c?.comment === 'string' && c.comment.trim().length > 25
        );

        if (validComment) {
          const rating = Number(validComment?.user_rating);
          rawHighlights.push({
            source: rating > 0 ? `Trakt · ★ ${rating}/10` : 'Trakt',
            author: `@${String(validComment?.user?.username || 'cinefilo')}`,
            upvotes: Number(validComment?.likes) || 1,
            headline: `Opinión en Trakt`,
            quote: cleanText(validComment.comment, 340),
            permalink: `https://trakt.tv/${pluralType}/${slug}/comments`,
          });
        }
      }
    }

    if (title) {
      const contextQuery = `${title} ${year || (mediaType === 'tv' ? 'series' : 'movie')}`.trim();

      // 3. Reddit Cine y Series (r/movies + r/TrueFilm o r/television + r/televisionsuggestions)
      const subs = mediaType === 'tv' ? ['television', 'televisionsuggestions'] : ['movies', 'TrueFilm'];
      for (const sub of subs) {
        const rUrl = `https://api.pullpush.io/reddit/search/submission/?subreddit=${sub}&q=${encodeURIComponent(title)}&sort=desc&sort_type=score&size=6`;
        const rd = await fetchWithStatus(rUrl);
        const rPosts = Array.isArray(rd.data?.data) ? rd.data.data : [];
        const rValid = rPosts.find((p: any) => {
          const pTitle = typeof p?.title === 'string' ? p.title.trim() : '';
          return pTitle.length > 10 && pTitle.toLowerCase().includes(title.toLowerCase());
        });
        if (rValid) {
          const rawBody = typeof rValid.selftext === 'string' ? rValid.selftext.trim() : '';
          const validBody = rawBody.length > 20 && rawBody !== '[removed]' && rawBody !== '[deleted]';
          rawHighlights.push({
            source: `Reddit · r/${String(rValid.subreddit || sub)}`,
            author: `u/${String(rValid.author || 'redditor')}`,
            upvotes: Number(rValid.score) || 1,
            headline: String(rValid.title),
            quote: cleanText(validBody ? rawBody : rValid.title, 320),
            permalink: rValid.permalink ? `https://www.reddit.com${rValid.permalink}` : `https://www.reddit.com/search/?q=${encodeURIComponent(title)}`,
          });
          break;
        }
      }

      // 4. Bluesky (con filtro de relevancia audiovisual)
      const bskyUrl = `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(contextQuery)}&sort=top&limit=10`;
      const b = await fetchWithStatus(bskyUrl);
      const bPosts = Array.isArray(b.data?.posts) ? b.data.posts : [];
      const bValid = bPosts.find((p: any) => {
        const txt = typeof p?.record?.text === 'string' ? p.record.text.trim() : '';
        return txt.length > 25 && isRelevantToTitle(txt, title, mediaType);
      });
      if (bValid) {
        const handle = String(bValid?.author?.handle || 'usuario.bsky.social');
        const rkey = String(bValid?.uri || '').split('/').pop() || '';
        rawHighlights.push({
          source: 'Bluesky',
          author: `@${handle}`,
          upvotes: (Number(bValid?.likeCount) || 0) + (Number(bValid?.repostCount) || 0) || 1,
          headline: String(bValid?.author?.displayName || handle),
          quote: cleanText(bValid.record.text, 320),
          permalink: rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : `https://bsky.app/search?q=${encodeURIComponent(title)}`,
        });
      }

      // 5. Mastodon (con filtro de relevancia audiovisual)
      const mUrl = `https://mastodon.social/api/v2/search?q=${encodeURIComponent(contextQuery)}&type=statuses&limit=8`;
      const md = await fetchWithStatus(mUrl);
      const mPosts = Array.isArray(md.data?.statuses) ? md.data.statuses : [];
      const mValid = mPosts.find((s: any) => {
        const txt = String(s?.content || '').replace(/<[^>]*>?/gm, ' ').trim();
        return txt.length > 30 && isRelevantToTitle(txt, title, mediaType);
      });
      if (mValid) {
        rawHighlights.push({
          source: 'Mastodon',
          author: `@${String(mValid?.account?.acct || 'usuario')}`,
          upvotes: (Number(mValid?.favourites_count) || 0) + (Number(mValid?.reblogs_count) || 0) || 1,
          headline: String(mValid?.account?.display_name || 'Mastodon'),
          quote: cleanText(mValid.content, 320),
          permalink: String(mValid.url || 'https://mastodon.social/explore'),
        });
      }
    }

    const highlights = await Promise.all(
      rawHighlights.map(async (item) => {
        const tr = await translateToSpanish(item.quote);
        return {
          ...item,
          originalQuote: item.quote,
          quote: tr.text,
          translated: tr.translated,
        };
      })
    );

    return res.status(200).json({
      highlight: highlights[0] || null,
      highlights,
    });
  } catch (err: any) {
    return res.status(200).json({ highlight: null, highlights: [], fatalError: String(err?.message || err) });
  }
}