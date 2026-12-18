import { createClient } from '@supabase/supabase-js';

export const config = { runtime: 'nodejs' };

type VercelDeployment = {
  uid: string;
  name: string;
  url: string;
  state?: string;
  readyState?: string;
  createdAt: number;
  target?: string | null;
  meta?: {
    githubCommitRef?: string;
    githubCommitMessage?: string;
    githubCommitSha?: string;
  };
};

function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}


async function resolveTmdbTitle(mediaId: number, mediaType: string | null | undefined, tmdbKey: string): Promise<string | null> {
  if (!tmdbKey) return null;
  const type = mediaType === 'tv' ? 'tv' : 'movie';
  try {
    const res = await fetch(`https://api.themoviedb.org/3/${type}/${mediaId}?api_key=${tmdbKey}&language=es-MX`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.title || json.name || json.original_title || json.original_name || null;
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !serviceKey) {
    return res.status(500).json({ error: 'Supabase admin credentials not configured' });
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: authError } = await adminClient.auth.getUser(token);
  const user = userData?.user;
  if (authError || !user?.email) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }

  const allowedAdmins = getAdminEmails();
  const isAdmin =
    allowedAdmins.has(user.email.toLowerCase()) ||
    user.app_metadata?.role === 'admin';

  if (!isAdmin) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const [watchlistRes, watchedRes, reviewsRes, hypeRes] = await Promise.all([
    adminClient.from('watchlist').select('media_id', { count: 'exact' }),
    adminClient.from('watched_items').select('media_id', { count: 'exact' }),
    adminClient.from('reviews').select('id', { count: 'exact' }),
    adminClient.from('hype_votes').select('media_id', { count: 'exact' }),
  ]);

  const recentWatchlistRes = await adminClient
    .from('watchlist')
    .select('*')
    .limit(15);

  let deployments: Array<{
    id: string;
    url: string;
    state: string;
    target: string;
    createdAt: number;
    branch: string | null;
    commitMessage: string | null;
    commitSha: string | null;
  }> = [];

  const vercelToken = process.env.VERCEL_TOKEN || '';
  const projectId = process.env.VERCEL_PROJECT_ID || '';
  const teamId = process.env.VERCEL_TEAM_ID || '';

  if (vercelToken) {
    try {
      const params = new URLSearchParams({ limit: '8' });
      if (projectId) params.set('projectId', projectId);
      if (teamId) params.set('teamId', teamId);

      const vRes = await fetch(`https://api.vercel.com/v6/deployments?${params.toString()}`, {
        headers: { Authorization: `Bearer ${vercelToken}` },
      });

      if (vRes.ok) {
        const vJson = await vRes.json();
        const list: VercelDeployment[] = Array.isArray(vJson?.deployments) ? vJson.deployments : [];
        deployments = list.map((d) => ({
          id: d.uid,
          url: `https://${d.url}`,
          state: d.readyState || d.state || 'UNKNOWN',
          target: d.target || 'preview',
          createdAt: d.createdAt,
          branch: d.meta?.githubCommitRef || null,
          commitMessage: d.meta?.githubCommitMessage || null,
          commitSha: d.meta?.githubCommitSha ? d.meta.githubCommitSha.slice(0, 7) : null,
        }));
      }
    } catch {
      // No tumbar la respuesta si Vercel API falla momentáneamente
    }
  }

  return res.status(200).json({
    ok: true,
    admin: { email: user.email, id: user.id },
    supabase: {
      watchlistTotal: watchlistRes.count ?? watchlistRes.data?.length ?? null,
      watchedTotal: watchedRes.count ?? watchedRes.data?.length ?? null,
      reviewsTotal: reviewsRes.count ?? reviewsRes.data?.length ?? null,
      hypeVotesTotal: hypeRes.count ?? hypeRes.data?.length ?? null,
      watchlistError: watchlistRes.error?.message || recentWatchlistRes.error?.message || null,
      watchedError: watchedRes.error?.message || null,
      recentWatchlist: await Promise.all(
        (recentWatchlistRes.data || []).map(async (row: any) => {
          const existingTitle = row.title || row.name || null;
          if (existingTitle) return { ...row, title: existingTitle };
          const tmdbKey = process.env.TMDB_API_KEY || process.env.VITE_TMDB_API_KEY || '';
          const resolved = await resolveTmdbTitle(row.media_id, row.media_type, tmdbKey);
          return { ...row, title: resolved };
        })
      ),
    },
    vercel: {
      configured: Boolean(vercelToken),
      deployments,
    },
    checkedAt: new Date().toISOString(),
  });
}
