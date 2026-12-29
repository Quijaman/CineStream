import type { VercelRequest, VercelResponse } from '@vercel/node';

interface PublishBody {
  slug?: string;
  markdown?: string;
  message?: string;
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
}

async function verifySupabaseAdmin(authHeader?: string): Promise<{ ok: boolean; reason?: string }> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  const adminEmailsRaw = process.env.EDITORIAL_ADMIN_EMAILS || process.env.ADMIN_EMAILS || '';

  if (!supabaseUrl || !anonKey) {
    return { ok: true };
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, reason: 'Falta token de sesión Bearer.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: anonKey,
    },
  });

  if (!userRes.ok) {
    return { ok: false, reason: 'Sesión inválida o expirada.' };
  }

  const userData = (await userRes.json()) as { email?: string; user_metadata?: { role?: string } };
  const allowedEmails = adminEmailsRaw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const email = (userData.email || '').toLowerCase();
  const role = (userData.user_metadata?.role || '').toLowerCase();

  if (allowedEmails.length > 0 && !allowedEmails.includes(email) && role !== 'admin') {
    return { ok: false, reason: 'Tu cuenta no tiene permisos de administrador.' };
  }

  return { ok: true };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido. Usa POST.' });
  }

  const authCheck = await verifySupabaseAdmin(req.headers.authorization);
  if (!authCheck.ok) {
    return res.status(401).json({ error: authCheck.reason || 'No autorizado.' });
  }

  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER || 'Quijaman';
  const repo = process.env.GITHUB_REPO || 'cinestream-mx';
  const branch = process.env.GITHUB_BRANCH || 'main';

  if (!token) {
    return res.status(500).json({ error: 'Falta GITHUB_TOKEN en Vercel.' });
  }

  const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as PublishBody;
  const slug = sanitizeSlug(String(body.slug || ''));
  const markdown = String(body.markdown || '');

  if (!slug || !markdown.trim()) {
    return res.status(400).json({ error: 'Faltan slug o contenido markdown.' });
  }

  const filePath = `content/articles/${slug}.md`;
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${filePath}`;

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  let existingSha: string | undefined;
  const checkRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
    headers: ghHeaders,
  });

  if (checkRes.ok) {
    const existing = (await checkRes.json()) as { sha?: string };
    existingSha = existing.sha;
  }

  const contentBase64 = Buffer.from(markdown, 'utf8').toString('base64');
  const commitMessage =
    (body.message && body.message.trim()) ||
    (existingSha ? `Actualizar articulo editorial ${slug}` : `Publicar articulo editorial ${slug}`);

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers: ghHeaders,
    body: JSON.stringify({
      message: commitMessage,
      content: contentBase64,
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  const putData = (await putRes.json()) as {
    commit?: { html_url?: string; sha?: string };
    message?: string;
  };

  if (!putRes.ok) {
    return res.status(putRes.status).json({
      error: putData.message || 'Error al guardar el artículo en GitHub.',
    });
  }

  return res.status(200).json({
    ok: true,
    path: filePath,
    updated: Boolean(existingSha),
    commitSha: putData.commit?.sha,
    commitUrl: putData.commit?.html_url,
  });
}
