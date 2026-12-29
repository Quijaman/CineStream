import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { getAllArticles, type EditorialArticle } from '../lib/editorial';

type ArticleType = EditorialArticle['type'];

interface EditorialPageProps {
  activeSlug?: string | null;
  onSelectArticle?: (slug: string | null) => void;
  onSelectSlug?: (slug: string | null) => void;
  onOpenEditor?: (slug?: string) => void;
  theme?: 'light' | 'dark';
}

interface TmdbMediaMeta {
  posterPath: string | null;
  backdropPath: string | null;
  title?: string;
}

interface EditorialUiTokens {
  isLight: boolean;
  page: string;
  surface: string;
  surfaceSoft: string;
  border: string;
  heading: string;
  body: string;
  muted: string;
  eyebrow: string;
  pillIdle: string;
  pillActive: string;
  quote: string;
  badge: string;
  heroGrad: string;
  cta: string;
}

const tmdbCache = new Map<string, TmdbMediaMeta>();
const STORAGE_PREFIX = 'cinestream_tmdb_meta_v1:';

const FILTER_TYPES: Array<{ id: 'all' | ArticleType; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'review' as ArticleType, label: 'Reseña' },
  { id: 'list' as ArticleType, label: 'Lista curada' },
  { id: 'guide' as ArticleType, label: 'Guía de streaming' },
  { id: 'radar' as ArticleType, label: 'Radar / Estrenos' },
];

const TYPE_LABELS: Partial<Record<ArticleType, string>> & Record<string, string> = {
  review: 'Reseña',
  list: 'Lista curada',
  guide: 'Guía de streaming',
  radar: 'Radar / Estrenos',
};

function resolveIsLight(theme?: 'light' | 'dark'): boolean {
  if (theme === 'light') return true;
  if (theme === 'dark') return false;
  if (typeof window !== 'undefined') {
    try {
      const mode = localStorage.getItem('cinestream_theme_mode');
      const val = localStorage.getItem('cinestream_theme_value');
      if (mode === 'manual' && (val === 'light' || val === 'dark')) {
        return val === 'light';
      }
    } catch {}
  }
  if (typeof document === 'undefined') return false;
  const html = document.documentElement;
  const body = document.body;
  return [html, body].some((el) => {
    if (!el) return false;
    const t = (el.getAttribute('data-theme') || el.getAttribute('data-color-mode') || '').toLowerCase();
    return t === 'light' || el.classList.contains('light') || el.classList.contains('theme-light');
  });
}

function buildUiTokens(isLight: boolean): EditorialUiTokens {
  if (isLight) {
    return {
      isLight: true,
      page: 'min-h-screen bg-[#f6f5f2] text-zinc-900 transition-colors',
      surface: 'bg-white border border-zinc-200/90 shadow-sm',
      surfaceSoft: 'bg-zinc-100/80 border border-zinc-200',
      border: 'border-zinc-200',
      heading: 'text-zinc-950',
      body: 'text-zinc-800',
      muted: 'text-zinc-600',
      eyebrow: 'text-amber-700',
      pillIdle: 'bg-white text-zinc-700 border border-zinc-300 hover:border-zinc-900 hover:text-zinc-950',
      pillActive: 'bg-zinc-950 text-amber-300 border border-zinc-950 shadow-sm',
      quote: 'border-l-4 border-amber-600 bg-amber-50/80 text-zinc-800',
      badge: 'bg-zinc-900 text-amber-300',
      heroGrad: 'from-[#f6f5f2] via-[#f6f5f2]/75 to-transparent',
      cta: 'bg-zinc-950 hover:bg-zinc-800 text-amber-300',
    };
  }
  return {
    isLight: false,
    page: 'min-h-screen bg-[#09090b] text-zinc-100 transition-colors',
    surface: 'bg-zinc-900/85 border border-white/10 shadow-xl',
    surfaceSoft: 'bg-zinc-950/70 border border-white/10',
    border: 'border-white/10',
    heading: 'text-white',
    body: 'text-zinc-200',
    muted: 'text-zinc-400',
    eyebrow: 'text-amber-400',
    pillIdle: 'bg-zinc-900 text-zinc-300 border border-white/10 hover:border-amber-400/50 hover:text-white',
    pillActive: 'bg-amber-400 text-zinc-950 border border-amber-400 font-semibold',
    quote: 'border-l-4 border-amber-400 bg-zinc-900/90 text-zinc-200',
    badge: 'bg-white/10 text-amber-300',
    heroGrad: 'from-[#09090b] via-[#09090b]/75 to-transparent',
    cta: 'bg-amber-400 hover:bg-amber-300 text-zinc-950',
  };
}

function readCachedTmdb(key: string): TmdbMediaMeta | null {
  if (tmdbCache.has(key)) return tmdbCache.get(key) ?? null;
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TmdbMediaMeta;
    tmdbCache.set(key, parsed);
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedTmdb(key: string, value: TmdbMediaMeta): void {
  tmdbCache.set(key, value);
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {}
}

function extractFirstMarkdownImage(body: string): string | null {
  const m = body.match(/!\[[^\]]*\]\(([^)]+)\)/);
  return m && m[1] ? m[1].trim() : null;
}

function toTmdbImageUrl(path: string | null | undefined, size: 'w500' | 'w780' | 'w1280' = 'w780'): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith('/') ? path : '/' + path;
  return 'https://image.tmdb.org/t/p/' + size + clean;
}

async function fetchTmdbMeta(tmdbId: number, region = 'MX'): Promise<TmdbMediaMeta> {
  const key = 'movie:' + tmdbId + ':' + region;
  const cached = readCachedTmdb(key);
  if (cached) return cached;
  try {
    const res = await fetch('/api/details?id=' + encodeURIComponent(String(tmdbId)) + '&mediaType=movie&region=' + encodeURIComponent(region));
    if (!res.ok) throw new Error('details failed');
    const data = await res.json();
    const meta: TmdbMediaMeta = {
      posterPath: data && data.poster_path ? data.poster_path : null,
      backdropPath: data && data.backdrop_path ? data.backdrop_path : null,
      title: data && typeof data.title === 'string' ? data.title : undefined,
    };
    writeCachedTmdb(key, meta);
    return meta;
  } catch {
    const fallback: TmdbMediaMeta = { posterPath: null, backdropPath: null };
    writeCachedTmdb(key, fallback);
    return fallback;
  }
}

function formatRatingFiveScale(raw: unknown): string | null {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  const normalized = num > 5 ? Math.min(5, Math.round((num / 2) * 2) / 2) : Math.min(5, Math.round(num * 2) / 2);
  return normalized.toFixed(1).replace(/\.0$/, '') + '/5';
}

function renderInline(text: string, ui: EditorialUiTokens): ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  const parts = text.split(tokenRegex).filter(Boolean);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx} className={'font-semibold ' + ui.heading}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*')) {
      return <em key={idx} className='italic'>{part.slice(1, -1)}</em>;
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1];
      const href = linkMatch[2];
      return (
        <a key={idx} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel={href.startsWith('http') ? 'noopener noreferrer' : undefined} className={'underline underline-offset-4 font-medium ' + (ui.isLight ? 'text-amber-800 hover:text-zinc-950' : 'text-amber-300 hover:text-amber-200')}>
          {label}
        </a>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function MarkdownBody({ content, ui }: { content: string; ui: EditorialUiTokens }) {
  const cleaned = content
    .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
    .replace(/^>\s*$/gm, '')
    .replace(/Escribe aquí tu contexto inicial\.?/gi, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const blocks = cleaned.split(/\n{2,}/);
  return (
    <div className={'space-y-5 leading-relaxed text-[15px] sm:text-base ' + ui.body}>
      {blocks.map((block, index) => {
        const trimmed = block.trim();
        if (!trimmed || trimmed === '##' || trimmed === '###' || trimmed === '>') return null;
        if (trimmed.startsWith('### ')) {
          return <h3 key={index} className={'text-lg sm:text-xl font-semibold pt-2 ' + ui.eyebrow}>{renderInline(trimmed.slice(4), ui)}</h3>;
        }
        if (trimmed.startsWith('## ')) {
          return <h2 key={index} className={'text-xl sm:text-2xl font-bold pt-4 pb-1.5 border-b ' + ui.heading + ' ' + ui.border}>{renderInline(trimmed.slice(3), ui)}</h2>;
        }
        if (trimmed.startsWith('# ')) {
          return <h2 key={index} className={'text-2xl sm:text-3xl font-bold pt-3 ' + ui.heading}>{renderInline(trimmed.slice(2), ui)}</h2>;
        }
        if (trimmed.startsWith('> ')) {
          const quoteText = trimmed.split('\n').map((l) => l.replace(/^>\s?/, '').trim()).filter(Boolean).join(' ');
          if (!quoteText) return null;
          return <blockquote key={index} className={'px-4 py-3 rounded-r-xl italic ' + ui.quote}>{renderInline(quoteText, ui)}</blockquote>;
        }
        const lines = trimmed.split('\n');
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return <ul key={index} className='list-disc pl-6 space-y-1.5'>{lines.map((l, li) => <li key={li}>{renderInline(l.trim().replace(/^[-*]\s+/, ''), ui)}</li>)}</ul>;
        }
        return <p key={index}>{renderInline(trimmed, ui)}</p>;
      })}
    </div>
  );
}

function EditorialBodyImages({ body }: { body?: string }) {
  if (!body) return null;
  const matches = Array.from(body.matchAll(/!\[([^\]]*)\]\(([^)\s]+)\)/g));
  if (matches.length === 0) return null;
  return (
    <div className="my-6 space-y-4">
      {matches.map((m, idx) => (
        <figure key={idx} className="space-y-1.5">
          <img
            src={m[2]}
            alt={m[1] || "Imagen del artículo"}
            className="w-full max-h-[460px] object-cover rounded-2xl border border-black/10 shadow-sm"
          />
          {m[1] && <figcaption className="text-xs opacity-70">{m[1]}</figcaption>}
        </figure>
      ))}
    </div>
  );
}
export function EditorialPage(props: EditorialPageProps) {
  return (
    <section className="max-w-4xl mx-auto px-4 py-10 space-y-6">
      <h1 className="text-2xl font-bold">{props.activeSlug || "Editorial"}</h1>
      <EditorialBodyImages body={props.activeSlug ? (getAllArticles(false).find((a) => a.slug === props.activeSlug) as any)?.body : undefined} />
    </section>
  );
}
export default EditorialPage;
