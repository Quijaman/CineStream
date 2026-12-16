import type { VercelRequest, VercelResponse } from '@vercel/node';

interface SocialHighlight {
  source: string;
  author: string;
  upvotes: number;
  headline: string;
  quote: string;
  permalink: string;
}

async function fetchWithStatus(url: string, timeoutMs = 4500): Promise<{ ok: boolean; status: number; data: any; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; CineStreamBot/1.0; +https://vercel.app)',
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

function cleanText(raw: string, maxLen = 320): string {
  const text = raw.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 3)}...` : text;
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

    if (!debug) {
      res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
    }

    if (!title && !id) {
      return res.status(200).json({ highlight: null, highlights: [] });
    }

    const debugInfo: Record<string, any> = {
      hasTmdbKey: Boolean(TMDB_KEY),
      params: { id, title, year, mediaType },
    };

    const highlights: SocialHighlight[] = [];

    // 1. TMDB Reviews
    if (TMDB_KEY && id) {
      for (const lang of ['es-MX', 'en-US']) {
        const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}/reviews?api_key=${encodeURIComponent(TMDB_KEY)}&language=${lang}&page=1`;
        const r = await fetchWithStatus(url);
        debugInfo[`tmdb_${lang}`] = { status: r.status, count: Array.isArray(r.data?.results) ? r.data.results.length : 0, error: r.error };
        const rev = Array.isArray(r.data?.results)
          ? r.data.results.find((item: any) => typeof item?.content === 'string' && item.content.trim().length > 20)
          : null;
        if (rev) {
          const rating = Number(rev?.author_details?.rating);
          highlights.push({
            source: rating > 0 ? `Comunidad TMDB · ★ ${rating}/10` : 'Comunidad TMDB',
            author: String(rev.author || 'Espectador'),
            upvotes: rating > 0 ? Math.round(rating * 10) : 10,
            headline: `Reseña de ${String(rev.author || 'un espectador')}`,
            quote: cleanText(rev.content, 340),
            permalink: String(rev.url || `https://www.themoviedb.org/${mediaType}/${id}/reviews`),
          });
          break;
        }
      }
    }

    // 2. Bluesky
    if (title) {
      const bskyUrl = `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(title)}&sort=top&limit=6`;
      const b = await fetchWithStatus(bskyUrl);
      const bPosts = Array.isArray(b.data?.posts) ? b.data.posts : [];
      debugInfo.bluesky = { status: b.status, count: bPosts.length, error: b.error };
      const bValid = bPosts.find((p: any) => typeof p?.record?.text === 'string' && p.record.text.trim().length > 25);
      if (bValid) {
        const handle = String(bValid?.author?.handle || 'usuario.bsky.social');
        const rkey = String(bValid?.uri || '').split('/').pop() || '';
        highlights.push({
          source: 'Bluesky',
          author: `@${handle}`,
          upvotes: (Number(bValid?.likeCount) || 0) + (Number(bValid?.repostCount) || 0) || 1,
          headline: String(bValid?.author?.displayName || handle),
          quote: cleanText(bValid.record.text, 320),
          permalink: rkey ? `https://bsky.app/profile/${handle}/post/${rkey}` : `https://bsky.app/search?q=${encodeURIComponent(title)}`,
        });
      }

      // 3. Reddit (PullPush)
      const sub = mediaType === 'tv' ? 'television' : 'movies';
      const rUrl = `https://api.pullpush.io/reddit/search/submission/?subreddit=${sub}&q=${encodeURIComponent(title)}&sort=desc&sort_type=score&size=5`;
      const rd = await fetchWithStatus(rUrl);
      const rPosts = Array.isArray(rd.data?.data) ? rd.data.data : [];
      debugInfo.reddit = { status: rd.status, count: rPosts.length, error: rd.error };
      const rValid = rPosts.find((p: any) => typeof p?.title === 'string' && p.title.trim().length > 10);
      if (rValid) {
        const rawBody = typeof rValid.selftext === 'string' ? rValid.selftext.trim() : '';
        const validBody = rawBody.length > 20 && rawBody !== '[removed]' && rawBody !== '[deleted]';
        highlights.push({
          source: `Reddit · r/${String(rValid.subreddit || sub)}`,
          author: `u/${String(rValid.author || 'redditor')}`,
          upvotes: Number(rValid.score) || 1,
          headline: String(rValid.title),
          quote: cleanText(validBody ? rawBody : rValid.title, 320),
          permalink: rValid.permalink ? `https://www.reddit.com${rValid.permalink}` : `https://www.reddit.com/search/?q=${encodeURIComponent(title)}`,
        });
      }

      // 4. Mastodon
      const mUrl = `https://mastodon.social/api/v2/search?q=${encodeURIComponent(title)}&type=statuses&limit=5`;
      const md = await fetchWithStatus(mUrl);
      const mPosts = Array.isArray(md.data?.statuses) ? md.data.statuses : [];
      debugInfo.mastodon = { status: md.status, count: mPosts.length, error: md.error };
      const mValid = mPosts.find((s: any) => String(s?.content || '').replace(/<[^>]*>?/gm, ' ').trim().length > 30);
      if (mValid) {
        highlights.push({
          source: 'Mastodon',
          author: `@${String(mValid?.account?.acct || 'usuario')}`,
          upvotes: (Number(mValid?.favourites_count) || 0) + (Number(mValid?.reblogs_count) || 0) || 1,
          headline: String(mValid?.account?.display_name || 'Mastodon'),
          quote: cleanText(mValid.content, 320),
          permalink: String(mValid.url || 'https://mastodon.social/explore'),
        });
      }
    }

    return res.status(200).json({
      highlight: highlights[0] || null,
      highlights,
      ...(debug ? { debug: debugInfo } : {}),
    });
  } catch (err: any) {
    return res.status(200).json({ highlight: null, highlights: [], fatalError: String(err?.message || err) });
  }
}