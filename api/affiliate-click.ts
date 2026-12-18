import { createClient } from '@supabase/supabase-js';

export const config = { runtime: 'nodejs' };

function getAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS || '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseUrl || !serviceKey) {
    return res.status(200).json({ ok: false });
  }

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const platform = String(body.platform || 'unknown').slice(0, 80);
  const title = body.title ? String(body.title).slice(0, 180) : null;
  const mediaId = Number.isFinite(Number(body.mediaId)) ? Number(body.mediaId) : null;
  const mediaType = body.mediaType === 'tv' || body.mediaType === 'movie' ? body.mediaType : null;
  const placement = String(body.placement || 'modal').slice(0, 60);
  let excluded = Boolean(body.excluded);

  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (token) {
    const { data } = await adminClient.auth.getUser(token);
    const u = data?.user;
    if (u?.email) {
      const admins = getAdminEmails();
      if (admins.has(u.email.toLowerCase()) || u.app_metadata?.role === 'admin') {
        excluded = true;
      }
    }
  }

  const { error } = await adminClient.from('affiliate_clicks').insert({
    platform,
    title,
    media_id: mediaId,
    media_type: mediaType,
    placement,
    is_admin_excluded: excluded,
  });

  if (error) {
    return res.status(500).json({ ok: false, error: error.message });
  }

  return res.status(200).json({ ok: true, excluded });
}
