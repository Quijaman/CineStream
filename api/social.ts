import type { VercelRequest, VercelResponse } from '@vercel/node';

interface SocialHighlight {
  source: string;
  author: string;
  upvotes: number;
  headline: string;
  quote: string;
  permalink: string;
}

async function fetchJson(url: string, timeoutMs = 3500): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CineStreamMX/1.0' },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    clearTimeout(timer);
    return null;
  }
}

function cleanText(raw: string, maxLen = 320): string {
  const text = raw.replace(/<[^>]*>?/gm, ' ').replace(/\s+/g, ' ').trim();
  return text.length > maxLen ? `${text.slice(0, maxLen - 3)}...` : text;
}

async function fromTmdb(id: string, mediaType: string, apiKey?: string): Promise<SocialHighlight | null> {
  if (!apiKey || !id) return null;
  for (const lang of ['es-MX', 'en-US']) {
    const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}/reviews?api_key=${encodeURIComponent(apiKey)}&language=${lang}&page=1`;
    const data = await fetchJson(url);
    const rev = Array.isArray(data?.results)
      ? data.results.find((item: any) => typeof item?.content === 'string' && item.content.trim().length > 25)
      : null;

    if (rev) {
      const rating = Number(rev?.author_details?.rating);
      return {
        source: rating > 0 ? `Comunidad TMDB · ★ ${rating}/10` : 'Comunidad TMDB',
        author: String(rev.author || 'Espectador'),
        upvotes: rating > 0 ? Math.round(rating * 10) : 10,
        headline: `Reseña de ${String(rev.author || 'un espectador')}`,
        quote: cleanText(rev.content, 340),
        permalink: String(rev.url || `https://www.themoviedb.org/${mediaType}/${id}/reviews`),
      };
    }
  }
  return null;
}

async function fromBluesky(title: string, year: string, mediaType: string): Promise<SocialHighlight | null> {
  if (!title) return null;
  const tag = mediaType === 'tv' ? 'series' : 'movie';
  const q = encodeURIComponent(`${title} ${year || tag}`.trim());
  const url = `https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts?q=${q}&sort=top&limit=6`;
  const data = await fetchJson(url);
  const posts = Array.isArray(data?.posts) ? data.posts : [];

  const valid = posts.find((p: any) => {
    const text = p?.record?.text;
    return typeof text === 'string' && text.trim().length > 35 && text.toLowerCase().includes(title.toLowerCase());
  });

  if (!valid) return null;
  const handle = String(valid?.author?.handle || 'usuario.bsky.social');
  const rkey = String(valid?.uri || '').split('/').pop() || '';
  return {
    source: 'Bluesky',
    author: `@${handle}`,
    upvotes: (Number(valid?.likeCount) || 0) + (Number(valid?.repostCount) || 0) || 1,
    headline: String(valid?.author?.displayName || handle),
    quote: cleanText(valid.record.text, 320),
    permalink: rkey
      ? `https://bsky.app/profile/${handle}/post/${rkey}`
      : `https://bsky.app/search?q=${encodeURIComponent(title)}`,
  };
}

async function fromReddit(title: string, year: string, mediaType: string): Promise<SocialHighlight | null> {
  if (!title) return null;
  const sub = mediaType === 'tv' ? 'television' : 'movies';
  const urls = [
    `https://api.pullpush.io/reddit/search/submission/?subreddit=${sub}&q=${encodeURIComponent(title)}&sort=desc&sort_type=score&size=5`,
    `https://api.pullpush.io/reddit/search/submission/?q=${encodeURIComponent(`${title} ${year}`.trim())}&sort=desc&sort_type=score&size=5`,
  ];

  for (const rUrl of urls) {
    const json = await fetchJson(rUrl);
    const posts = Array.isArray(json?.data) ? json.data : [];
    const best = posts.find((p: any) => typeof p?.title === 'string' && p.title.trim().length > 10);
    if (best) {
      const rawBody = typeof best.selftext === 'string' ? best.selftext.trim() : '';
      const validBody = rawBody.length > 20 && rawBody !== '[removed]' && rawBody !== '[deleted]';
      return {
        source: `Reddit · r/${String(best.subreddit || sub)}`,
        author: `u/${String(best.author || 'redditor')}`,
        upvotes: Number(best.score) || 1,
        headline: String(best.title),
        quote: cleanText(validBody ? rawBody : best.title, 320),
        permalink: best.permalink
          ? `https://www.reddit.com${best.permalink}`
          : `https://www.reddit.com/search/?q=${encodeURIComponent(title)}`,
      };
    }
  }
  return null;
}

async function fromMastodon(title: string): Promise<SocialHighlight | null> {
  if (!title) return null;
  const url = `https://mastodon.social/api/v2/search?q=${encodeURIComponent(title)}&type=statuses&limit=5`;
  const data = await fetchJson(url);
  const statuses = Array.isArray(data?.statuses) ? data.statuses : [];
  const valid = statuses.find((s: any) => {
    const plain = String(s?.content || '').replace(/<[^>]*>?/gm, ' ').trim();
    return plain.length > 40 && plain.toLowerCase().includes(title.toLowerCase());
  });

  if (!valid) return null;
  return {
    source: 'Mastodon',
    author: `@${String(valid?.account?.acct || 'usuario')}`,
    upvotes: (Number(valid?.favourites_count) || 0) + (Number(valid?.reblogs_count) || 0) || 1,
    headline: String(valid?.account?.display_name || valid?.account?.username || 'Publicación en Mastodon'),
    quote: cleanText(valid.content, 320),
    permalink: String(valid.url || `https://mastodon.social/explore`),
  };
}

async function fromHackerNews(title: string, mediaType: string): Promise<SocialHighlight | null> {
  if (!title) return null;
  const hnUrl = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(`${title} ${mediaType === 'tv' ? 'series' : 'movie'}`)}&tags=story&hitsPerPage=3`;
  const hnData = await fetchJson(hnUrl);
  const hit = Array.isArray(hnData?.hits)
    ? hnData.hits.find((h: any) => typeof h?.title === 'string' && h.title.toLowerCase().includes(title.toLowerCase()))
    : null;

  if (!hit) return null;
  return {
    source: 'Hacker News',
    author: String(hit.author || 'usuario'),
    upvotes: Number(hit.points) || 1,
    headline: String(hit.title),
    quote: cleanText(String(hit.story_text || hit.title), 320),
    permalink: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
    const q = (req.query || {}) as Record<string, string | string[]>;
    const id = String(Array.isArray(q.id) ? q.id[0] : q.id || '').trim();
    const title = String(Array.isArray(q.title) ? q.title[0] : q.title || '').trim();
    const year = String(Array.isArray(q.year) ? q.year[0] : q.year || '').trim();
    const mediaType = String(Array.isArray(q.mediaType) ? q.mediaType[0] : q.mediaType || 'movie') === 'tv' ? 'tv' : 'movie';
    const TMDB_KEY = process.env.TMDB_API_KEY;

    if (!title && !id) {
      return res.status(200).json({ highlight: null, highlights: [] });
    }

    const results = await Promise.allSettled([
      fromTmdb(id, mediaType, TMDB_KEY),
      fromBluesky(title, year, mediaType),
      fromReddit(title, year, mediaType),
      fromMastodon(title),
      fromHackerNews(title, mediaType),
    ]);

    const highlights = results
      .filter((r): r is PromiseFulfilledResult<SocialHighlight | null> => r.status === 'fulfilled')
      .map((r) => r.value)
      .filter((item): item is SocialHighlight => item !== null);

    return res.status(200).json({
      highlight: highlights[0] || null,
      highlights,
    });
  } catch {
    return res.status(200).json({ highlight: null, highlights: [] });
  }
}