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

  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) return res.status(401).json({ error: 'Missing bearer token' });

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
  if (!isAdmin) return res.status(403).json({ error: 'Forbidden' });

  const nowIso = new Date().toISOString();
  const { error } = await adminClient
    .from('admin_notifications_state')
    .upsert({ id: 'default', users_seen_at: nowIso, updated_at: nowIso });

  if (error) return res.status(500).json({ error: error.message });
  return res.status(200).json({ ok: true, usersSeenAt: nowIso });
}
