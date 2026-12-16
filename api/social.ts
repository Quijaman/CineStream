import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400');
  const { title = '', year = '', mediaType = 'movie' } = req.query as Record<string, string>;
  if (!title.trim()) return res.status(400).json({ error: 'Título requerido' });

  const sub = mediaType === 'tv' ? 'television' : 'movies';
  const query = `"${title}" ${year} (review OR discussion OR worth)`;
  const redditUrl = `https://www.reddit.com/r/${sub}/search.json?q=${encodeURIComponent(query)}&restrict_sr=1&sort=top&limit=3`;

  try {
    const response = await fetch(redditUrl, {
      headers: { 'User-Agent': 'CineStream/1.0 (Personal Media Aggregator)' },
    });
    const json = await response.json();
    const posts = json?.data?.children || [];
    if (posts.length === 0) return res.status(200).json({ highlight: null });

    const topPost = posts[0].data;
    const rawText: string = topPost.selftext?.trim() || topPost.title;
    const snippet = rawText.length > 320 ? `${rawText.slice(0, 317)}...` : rawText;

    return res.status(200).json({
      highlight: {
        source: `r/${sub}`,
        author: `u/${topPost.author}`,
        upvotes: topPost.score || 0,
        headline: topPost.title,
        quote: snippet,
        permalink: `https://www.reddit.com${topPost.permalink}`,
      },
    });
  } catch {
    return res.status(200).json({ highlight: null });
  }
}
