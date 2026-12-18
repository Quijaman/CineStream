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


  // Usuarios registrados y notificación de nuevos registros
  const allowedAdminsSet = getAdminEmails();
  const adminUserIds = new Set<string>([user.id]);
  let registeredUsersTotal = 0;
  let newUsersCount = 0;
  let seenAtIso = new Date(0).toISOString();
  let recentUsers: Array<{ id: string; email: string | null; created_at: string; isNew: boolean }> = [];

  try {
    const { data: notifRow } = await adminClient
      .from('admin_notifications_state')
      .select('users_seen_at')
      .eq('id', 'default')
      .maybeSingle();
    if (notifRow?.users_seen_at) seenAtIso = String(notifRow.users_seen_at);

    const { data: usersListData } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 200 });
    const allUsers = Array.isArray(usersListData?.users) ? usersListData.users : [];
    for (const u of allUsers) {
      const emailLc = String(u.email || '').toLowerCase();
      if (allowedAdminsSet.has(emailLc) || u.app_metadata?.role === 'admin') {
        adminUserIds.add(u.id);
      }
    }
    registeredUsersTotal = allUsers.length;
    const seenMs = Date.parse(seenAtIso) || 0;
    const sorted = [...allUsers].sort((a, b) => (Date.parse(b.created_at || '') || 0) - (Date.parse(a.created_at || '') || 0));
    newUsersCount = sorted.filter((u) => (Date.parse(u.created_at || '') || 0) > seenMs && !adminUserIds.has(u.id)).length;
    recentUsers = sorted.slice(0, 10).map((u) => ({
      id: u.id,
      email: u.email || null,
      created_at: u.created_at || '',
      isNew: (Date.parse(u.created_at || '') || 0) > seenMs && !adminUserIds.has(u.id),
    }));
  } catch {}

  // Visitas excluyendo admins y marcadas como excluidas
  let visitsTotal = 0;
  let visits24h = 0;
  let visits7d = 0;
  try {
    const { data: visitRows } = await adminClient
      .from('site_visits')
      .select('visitor_id, is_admin_excluded, created_at')
      .order('created_at', { ascending: false })
      .limit(5000);
    const nowMs = Date.now();
    const d24 = nowMs - 24 * 60 * 60 * 1000;
    const d7 = nowMs - 7 * 24 * 60 * 60 * 1000;
    for (const v of visitRows || []) {
      if (v.is_admin_excluded) continue;
      if (v.visitor_id && adminUserIds.has(String(v.visitor_id))) continue;
      visitsTotal += 1;
      const t = Date.parse(v.created_at || '') || 0;
      if (t >= d24) visits24h += 1;
      if (t >= d7) visits7d += 1;
    }
  } catch {}

  const usersStats = {
    total: registeredUsersTotal,
    newCount: newUsersCount,
    seenAt: seenAtIso,
    recent: recentUsers,
  };
  const visitsStats = {
    total: visitsTotal,
    last24h: visits24h,
    last7d: visits7d,
  };


  // Clics de afiliados (excluyendo admin)
  let clicksTotal = 0;
  let clicks7d = 0;
  const byPlatform: Record<string, number> = {};
  try {
    const { data: clickRows } = await adminClient
      .from('affiliate_clicks')
      .select('platform, is_admin_excluded, created_at')
      .order('created_at', { ascending: false })
      .limit(5000);
    const d7 = Date.now() - 7 * 24 * 60 * 60 * 1000;
    for (const c of clickRows || []) {
      if (c.is_admin_excluded) continue;
      clicksTotal += 1;
      if ((Date.parse(c.created_at || '') || 0) >= d7) clicks7d += 1;
      const p = String(c.platform || 'otro');
      byPlatform[p] = (byPlatform[p] || 0) + 1;
    }
  } catch {}

  return res.status(200).json({
      affiliateClicks: { total: clicksTotal, last7d: clicks7d, byPlatform },
      users: usersStats,
      visits: visitsStats,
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
