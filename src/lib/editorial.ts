import {
  ArticleFrontmatter,
  ArticleLink,
  ArticleRegion,
  ArticleType,
} from '../types/editorial';

export interface EditorialArticle extends ArticleFrontmatter {
  body: string;
}

const rawArticles = import.meta.glob('../../content/articles/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

function parseFrontmatter(raw: string): { meta: Record<string, unknown>; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: raw.trim() };
  }

  const frontmatterBlock = match[1];
  const body = match[2].trim();
  const meta: Record<string, unknown> = {};
  const lines = frontmatterBlock.split(/\r?\n/);

  let currentLinks: ArticleLink[] = [];
  let inLinks = false;
  let activeLink: Partial<ArticleLink> | null = null;

  for (const line of lines) {
    if (inLinks) {
      const itemStart = line.match(/^\s*-\s*label:\s*(.+)$/);
      if (itemStart) {
        if (activeLink?.label && activeLink?.url) {
          currentLinks.push({
            label: activeLink.label,
            url: activeLink.url,
            kind: (activeLink.kind as ArticleLink['kind']) || 'external',
          });
        }
        activeLink = { label: unquote(itemStart[1]), kind: 'external' };
        continue;
      }

      const urlMatch = line.match(/^\s+url:\s*(.+)$/);
      if (urlMatch && activeLink) {
        activeLink.url = unquote(urlMatch[1]);
        continue;
      }

      const kindMatch = line.match(/^\s+kind:\s*(.+)$/);
      if (kindMatch && activeLink) {
        activeLink.kind = unquote(kindMatch[1]) as ArticleLink['kind'];
        continue;
      }

      if (!/^\s+/.test(line)) {
        if (activeLink?.label && activeLink?.url) {
          currentLinks.push({
            label: activeLink.label,
            url: activeLink.url,
            kind: (activeLink.kind as ArticleLink['kind']) || 'external',
          });
        }
        activeLink = null;
        inLinks = false;
      }
    }

    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, rawVal] = kv;

    if (key === 'links') {
      if (rawVal.trim() === '[]') {
        meta.links = [];
      } else {
        inLinks = true;
        currentLinks = [];
      }
      continue;
    }

    if (key === 'draft') {
      meta.draft = rawVal.trim() === 'true';
    } else if (key === 'rating') {
      const num = Number(rawVal.trim());
      if (!Number.isNaN(num)) meta.rating = num;
    } else if (key === 'tmdbIds') {
      const ids = rawVal
        .replace(/[\[\]]/g, '')
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => !Number.isNaN(n));
      meta.tmdbIds = ids;
    } else {
      meta[key] = unquote(rawVal);
    }
  }

  if (inLinks && activeLink?.label && activeLink?.url) {
    currentLinks.push({
      label: activeLink.label,
      url: activeLink.url,
      kind: (activeLink.kind as ArticleLink['kind']) || 'external',
    });
  }

  meta.links = currentLinks;
  return { meta, body };
}

export function getAllArticles(includeDrafts = false): EditorialArticle[] {
  const items: EditorialArticle[] = [];

  for (const [path, raw] of Object.entries(rawArticles)) {
    const fallbackSlug = path.split('/').pop()?.replace(/\.md$/i, '') || 'articulo';
    const { meta, body } = parseFrontmatter(raw);
    const isDraft = Boolean(meta.draft);

    if (!includeDrafts && isDraft) continue;

    items.push({
      title: String(meta.title || fallbackSlug),
      slug: String(meta.slug || fallbackSlug),
      type: (meta.type as ArticleType) || 'essay',
      region: (meta.region as ArticleRegion) || 'GLOBAL',
      category: String(meta.category || 'Editorial'),
      date: String(meta.date || '2026-12-29'),
      excerpt: String(meta.excerpt || ''),
      rating: typeof meta.rating === 'number' ? meta.rating : undefined,
      tmdbIds: Array.isArray(meta.tmdbIds) ? (meta.tmdbIds as number[]) : undefined,
      links: Array.isArray(meta.links) ? (meta.links as ArticleLink[]) : [],
      draft: isDraft,
      body,
    });
  }

  return items.sort((a, b) => b.date.localeCompare(a.date));
}

export function getArticleBySlug(slug: string, includeDrafts = false): EditorialArticle | undefined {
  return getAllArticles(includeDrafts).find((article) => article.slug === slug);
}
