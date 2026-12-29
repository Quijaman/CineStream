import type { VercelRequest, VercelResponse } from '@vercel/node';

interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  type: string;
  content?: string;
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

  if (!supabaseUrl || !anonKey) return { ok: true };
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, reason: 'Falta token de sesión Bearer.' };
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: anonKey },
  });
  if (!userRes.ok) return { ok: false, reason: 'Sesión inválida o expirada.' };

  const userData = (await userRes.json()) as { email?: string; user_metadata?: { role?: string } };
  const allowed = adminEmailsRaw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  const email = (userData.email || '').toLowerCase();
  const role = (userData.user_metadata?.role || '').toLowerCase();

  if (allowed.length > 0 && !allowed.includes(email) && role !== 'admin') {
    return { ok: false, reason: 'Tu cuenta no tiene permisos de administrador.' };
  }
  return { ok: true };
}

function parseFrontmatterSummary(raw: string) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { title: '', draft: false, date: '', body: raw };
  const fm = match[1];
  const title = fm.match(/^title:\s*"(.*)"$/m)?.[1]?.replace(/\\"/g, '"') || '';
  const draft = /^draft:\s*true\s*$/m.test(fm);
  const date = fm.match(/^date:\s*"?([^"\r\n]+)"?$/m)?.[1] || '';
  return { title, draft, date, body: match[2] };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const authCheck = await verifySupabaseAdmin(req.headers.authorization);
  if (!authCheck.ok) return res.status(401).json({ error: authCheck.reason || 'No autorizado.' });

  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER || 'Quijaman';
  const repo = process.env.GITHUB_REPO || 'CineStream';
  const branch = process.env.GITHUB_BRANCH || 'main';

  if (!token) return res.status(500).json({ error: 'Falta GITHUB_TOKEN en Vercel.' });

  const ghHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  const baseDirUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/content/articles`;

  if (req.method === 'GET') {
    const listRes = await fetch(`${baseDirUrl}?ref=${encodeURIComponent(branch)}`, { headers: ghHeaders });
    if (listRes.status === 404) return res.status(200).json({ articles: [] });
    if (!listRes.ok) {
      const err = (await listRes.json()) as { message?: string };
      return res.status(listRes.status).json({ error: err.message || 'No se pudo listar artículos.' });
    }

    const items = (await listRes.json()) as GitHubContentItem[];
    const mdFiles = items.filter((i) => i.type === 'file' && i.name.endsWith('.md'));

    const articles = await Promise.all(
      mdFiles.map(async (file) => {
        const slug = file.name.replace(/\.md$/, '');
        const fileRes = await fetch(`${baseDirUrl}/${encodeURIComponent(file.name)}?ref=${encodeURIComponent(branch)}`, {
          headers: ghHeaders,
        });
        let raw = '';
        if (fileRes.ok) {
          const data = (await fileRes.json()) as GitHubContentItem;
          raw = data.content ? Buffer.from(data.content, 'base64').toString('utf8') : '';
        }
        const meta = parseFrontmatterSummary(raw);
        return { slug, path: file.path, sha: file.sha, title: meta.title || slug, draft: meta.draft, date: meta.date, raw };
      })
    );

    return res.status(200).json({ articles });
  }

  if (req.method === 'DELETE') {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
      slug?: string;
      sha?: string;
    };
    const slug = sanitizeSlug(String(body.slug || ''));
    if (!slug) return res.status(400).json({ error: 'Slug inválido.' });

    const fileUrl = `${baseDirUrl}/${encodeURIComponent(`${slug}.md`)}`;
    let sha = body.sha;
    if (!sha) {
      const check = await fetch(`${fileUrl}?ref=${encodeURIComponent(branch)}`, { headers: ghHeaders });
      if (!check.ok) return res.status(404).json({ error: 'Artículo no encontrado en GitHub.' });
      sha = ((await check.json()) as { sha?: string }).sha;
    }

    const delRes = await fetch(fileUrl, {
      method: 'DELETE',
      headers: ghHeaders,
      body: JSON.stringify({ message: `Eliminar articulo editorial ${slug}`, sha, branch }),
    });
    const delData = (await delRes.json()) as { message?: string };
    if (!delRes.ok) return res.status(delRes.status).json({ error: delData.message || 'No se pudo eliminar.' });

    return res.status(200).json({ ok: true, slug });
  }

  return res.status(405).json({ error: 'Método no permitido.' });
}
