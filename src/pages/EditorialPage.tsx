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

function EditorialHeroCover({ tmdbIds, title }: { tmdbIds?: Array<string | number>; title: string }) {
  const [coverUrl, setCoverUrl] = useState<string>("");
  useEffect(() => {
    const firstId = Array.isArray(tmdbIds) ? String(tmdbIds[0] || "").trim() : "";
    if (!/^\d+$/.test(firstId)) return;
    let active = true;
    fetch("/api/details?id=" + encodeURIComponent(firstId) + "&mediaType=movie&region=MX")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const path = data.backdrop_path || data.poster_path;
        if (path) setCoverUrl("https://image.tmdb.org/t/p/" + (data.backdrop_path ? "w1280" : "w780") + path);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [tmdbIds]);
  if (!coverUrl) return null;
  return (
    <div className="mb-6 rounded-2xl overflow-hidden border border-black/10 shadow-md">
      <img src={coverUrl} alt={title} className="w-full max-h-[420px] object-cover" />
    </div>
  );
}
export function EditorialPage({ activeSlug, onSelectArticle, onSelectSlug, onOpenEditor, theme }: EditorialPageProps) {
  const [selectedType, setSelectedType] = useState<'all' | ArticleType>('all');
  const [mediaBySlug, setMediaBySlug] = useState<Record<string, TmdbMediaMeta>>({});
  const isLight = resolveIsLight(theme);
  const ui = useMemo(() => buildUiTokens(isLight), [isLight]);
  const articles = useMemo(() => getAllArticles(false), []);

  useEffect(() => {
    let active = true;
    const targets = articles.filter((a) => Array.isArray(a.tmdbIds) && a.tmdbIds.length > 0);
    if (targets.length === 0) return;
    Promise.all(
      targets.map(async (article) => {
        const meta = await fetchTmdbMeta(article.tmdbIds![0], article.region || 'MX');
        return [article.slug, meta] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setMediaBySlug((prev) => {
        const next = { ...prev };
        for (const [slug, meta] of entries) next[slug] = meta;
        return next;
      });
    });
    return () => { active = false; };
  }, [articles]);

  const activeArticle = useMemo(() => (!activeSlug ? undefined : articles.find((a) => a.slug === activeSlug)), [articles, activeSlug]);
  const filteredArticles = useMemo(() => (selectedType === 'all' ? articles : articles.filter((a) => a.type === selectedType)), [articles, selectedType]);

  const handleOpenSlug = (slug: string | null) => {
    const cb = onSelectArticle || onSelectSlug;
    if (cb) { cb(slug); return; }
    window.history.pushState({}, '', slug ? '/editorial/' + slug : '/editorial');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  if (activeArticle) {
    const media = mediaBySlug[activeArticle.slug];
    const heroImg = toTmdbImageUrl(media && media.backdropPath, 'w1280') || toTmdbImageUrl(media && media.posterPath, 'w780') || extractFirstMarkdownImage(activeArticle.body);
    const posterImg = toTmdbImageUrl(media && media.posterPath, 'w500');
    const primaryId = activeArticle.tmdbIds && activeArticle.tmdbIds[0];
    const fichaHref = primaryId ? '/ficha/movie-' + primaryId : null;
    const ratingText = formatRatingFiveScale((activeArticle as { rating?: unknown }).rating);
    return (
      <div className={ui.page}>
        <article className='max-w-4xl mx-auto px-4 sm:px-6 pt-24 pb-16 space-y-6'>
        {(() => {
          const currentArt = activeSlug ? getAllArticles(false).find((a) => a.slug === activeSlug) : undefined;
          const ids = (currentArt as unknown as { tmdbIds?: Array<string | number> })?.tmdbIds;
          return <EditorialHeroCover tmdbIds={ids} title={currentArt?.title || activeSlug || "Artículo"} />;
        })()}
          <div className={'flex flex-wrap items-center justify-between gap-3 border-b pb-4 ' + ui.border}>
            <button type='button' onClick={() => handleOpenSlug(null)} className={'text-sm font-medium transition ' + ui.eyebrow + ' hover:underline'}>← Volver a Editorial</button>
            <div className={'flex flex-wrap items-center gap-2 text-xs ' + ui.muted}>
              <span className={'px-2.5 py-1 rounded-full font-semibold ' + ui.badge}>{TYPE_LABELS[activeArticle.type] || activeArticle.type}</span>
              {activeArticle.region && <span>{activeArticle.region}</span>}
              {((activeArticle as unknown as { date?: string; publishedAt?: string }).date || (activeArticle as unknown as { publishedAt?: string }).publishedAt) && <span>• {((activeArticle as unknown as { date?: string; publishedAt?: string }).date || (activeArticle as unknown as { publishedAt?: string }).publishedAt)}</span>}
              {ratingText && <span className={'px-2 py-0.5 rounded-full font-semibold ' + ui.surfaceSoft + ' ' + ui.eyebrow}>★ {ratingText}</span>}
              {onOpenEditor && <button type='button' onClick={() => onOpenEditor(activeArticle.slug)} className={'ml-1 px-3 py-1 rounded-lg font-medium ' + ui.pillIdle}>Editar</button>}
            </div>
          </div>
          {(heroImg || posterImg || fichaHref) && (
            <div className={'relative overflow-hidden rounded-2xl ' + ui.surface}>
              {heroImg && <div className='relative h-56 sm:h-72 w-full'><img src={heroImg} alt={activeArticle.title} className='h-full w-full object-cover' /><div className={'absolute inset-0 bg-gradient-to-t ' + ui.heroGrad} /></div>}
              <div className='relative z-10 flex flex-col sm:flex-row sm:items-end gap-4 px-5 pb-5 -mt-14 sm:-mt-20'>
                {posterImg && <img src={posterImg} alt={(media && media.title) || activeArticle.title} className={'w-24 sm:w-28 rounded-xl object-cover shrink-0 shadow-xl border ' + ui.border} />}
                <div className='flex-1 space-y-2'>
                  {media && media.title && <p className={'text-xs uppercase tracking-wider font-semibold ' + ui.eyebrow}>Ficha vinculada: {media.title}</p>}
                  {fichaHref && <a href={fichaHref} className={'inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold transition ' + ui.cta}>Ver ficha en CineStream ↗</a>}
                </div>
              </div>
            </div>
          )}
          <header className='space-y-2'>
            <h1 className={'text-3xl sm:text-4xl font-bold tracking-tight ' + ui.heading}>{activeArticle.title}</h1>
            {((activeArticle as unknown as { subtitle?: string; excerpt?: string }).subtitle || (activeArticle as unknown as { excerpt?: string }).excerpt) && <p className={'text-lg italic ' + ui.muted}>{((activeArticle as unknown as { subtitle?: string; excerpt?: string }).subtitle || (activeArticle as unknown as { excerpt?: string }).excerpt)}</p>}
          </header>
          <div className={'rounded-2xl p-6 sm:p-8 ' + ui.surface}><MarkdownBody content={activeArticle.body} ui={ui} /></div>
          {Array.isArray(activeArticle.links) && activeArticle.links.length > 0 && (
            <section className={'rounded-2xl p-5 space-y-3 ' + ui.surface}>
              <h3 className={'text-xs font-semibold uppercase tracking-wider ' + ui.muted}>Enlaces relacionados</h3>
              <div className='flex flex-wrap gap-2'>
                {activeArticle.links.map((link, i) => (
                  <a key={link.url + '-' + i} href={link.url} target={link.url.startsWith('http') ? '_blank' : undefined} rel={link.url.startsWith('http') ? 'noopener noreferrer' : undefined} className={'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition ' + ui.pillIdle}>
                    <span>{link.label || link.url}</span><span aria-hidden='true'>↗</span>
                  </a>
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    );
  }

  return (
    <div className={ui.page}>
      <section className='max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-16 space-y-8'>
        <div className={'flex flex-wrap items-end justify-between gap-4 border-b pb-6 ' + ui.border}>
          <div className='space-y-1.5'>
            <p className={'text-xs font-semibold uppercase tracking-[0.2em] ' + ui.eyebrow}>Revista CineStream</p>
            <h1 className={'text-3xl sm:text-4xl font-bold tracking-tight ' + ui.heading}>Editorial</h1>
            <p className={'text-sm sm:text-base ' + ui.muted}>Reseñas originales, listas curadas, guías de streaming y radar de estrenos.</p>
          </div>
          {onOpenEditor && <button type='button' onClick={() => onOpenEditor()} className={'rounded-xl px-4 py-2 text-sm font-semibold transition ' + ui.cta}>+ Nuevo artículo</button>}
        </div>
        <div className='flex flex-wrap gap-2'>
          {FILTER_TYPES.map((tab) => (
            <button key={tab.id} type='button' onClick={() => setSelectedType(tab.id)} className={'rounded-full px-4 py-1.5 text-sm transition ' + (selectedType === tab.id ? ui.pillActive : ui.pillIdle)}>{tab.label}</button>
          ))}
        </div>
        {filteredArticles.length === 0 ? (
          <div className={'rounded-2xl p-10 text-center space-y-2 ' + ui.surface}>
            <p className={'text-base font-medium ' + ui.heading}>Todavía no hay artículos publicados en esta categoría.</p>
            <p className={'text-sm ' + ui.muted}>{onOpenEditor ? 'Publica un artículo con draft: false desde el editor y espera el despliegue.' : 'Explora la pestaña Todos o vuelve al catálogo para descubrir más títulos.'}</p>
          </div>
        ) : (
          <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'>
            {filteredArticles.map((article) => {
              const media = mediaBySlug[article.slug];
              const cardCover = toTmdbImageUrl(media && media.backdropPath, 'w780') || toTmdbImageUrl(media && media.posterPath, 'w500') || extractFirstMarkdownImage(article.body);
              const ratingText = formatRatingFiveScale((article as { rating?: unknown }).rating);
              return (
                <button key={article.slug} type='button' onClick={() => handleOpenSlug(article.slug)} className={'text-left group rounded-2xl overflow-hidden flex flex-col justify-between transition hover:-translate-y-0.5 ' + ui.surface}>
                  <div>
                    {cardCover && <div className={'h-44 w-full overflow-hidden border-b ' + ui.border + ' ' + ui.surfaceSoft}><img src={cardCover} alt={article.title} loading='lazy' className='h-full w-full object-cover group-hover:scale-[1.03] transition duration-300' /></div>}
                    <div className='p-5 space-y-2.5'>
                      <div className='flex items-center justify-between gap-2 text-xs'>
                        <span className={'px-2.5 py-0.5 rounded-full font-semibold ' + ui.badge}>{TYPE_LABELS[article.type] || article.type}</span>
                        <span className={ui.muted}>{article.region || 'GLOBAL'}</span>
                      </div>
                      <h2 className={'text-lg font-semibold leading-snug line-clamp-2 ' + ui.heading}>{article.title}</h2>
                      {((article as unknown as { subtitle?: string; excerpt?: string }).subtitle || (article as unknown as { excerpt?: string }).excerpt) && <p className={'text-sm line-clamp-2 ' + ui.muted}>{((article as unknown as { subtitle?: string; excerpt?: string }).subtitle || (article as unknown as { excerpt?: string }).excerpt)}</p>}
                    </div>
                  </div>
                  <div className={'px-5 py-3.5 border-t flex items-center justify-between text-xs ' + ui.border}>
                    <span className={ui.muted}>{((article as unknown as { date?: string; publishedAt?: string }).date || (article as unknown as { publishedAt?: string }).publishedAt) || 'Editorial'}</span>
                    <span className={'font-semibold ' + ui.eyebrow}>{ratingText ? '★ ' + ratingText + ' · ' : ''}Leer →</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default EditorialPage;
