import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { getAllArticles } from '../lib/editorial';
import { ARTICLE_TYPE_LABELS, ArticleType } from '../types/editorial';

interface EditorialPageProps {
  theme?: 'light' | 'dark';
  activeSlug?: string | null;
  onSelectSlug: (slug: string | null) => void;
  onOpenEditor?: () => void;
}


interface TmdbMediaMeta {
  posterPath: string | null;
  backdropPath: string | null;
  title?: string;
  voteAverage?: number;
}

const tmdbCache = new Map<string, TmdbMediaMeta>();
const STORAGE_PREFIX = 'cinestream_tmdb_meta_v1:';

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
  } catch {
    // ignore storage quota errors
  }
}

function extractFirstMarkdownImage(body: string): string | null {
  const m = body.match(/!\[[^\]]*\]\(([^)]+)\)/);
  return m?.[1]?.trim() || null;
}

function toTmdbImageUrl(path: string | null | undefined, size: 'w500' | 'w780' | 'w1280' = 'w780'): string | null {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `https://image.tmdb.org/t/p/${size}${clean}`;
}

async function fetchTmdbMeta(tmdbId: number, region = 'MX'): Promise<TmdbMediaMeta> {
  const key = `movie:${tmdbId}:${region}`;
  const cached = readCachedTmdb(key);
  if (cached) return cached;

  try {
    const res = await fetch(
      `/api/details?id=${encodeURIComponent(String(tmdbId))}&mediaType=movie&region=${encodeURIComponent(region)}`
    );
    if (!res.ok) throw new Error('details failed');
    const data = await res.json();
    const meta: TmdbMediaMeta = {
      posterPath: data?.poster_path ?? null,
      backdropPath: data?.backdrop_path ?? null,
      title: typeof data?.title === 'string' ? data.title : undefined,
      voteAverage: typeof data?.vote_average === 'number' ? data.vote_average : undefined,
    };
    writeCachedTmdb(key, meta);
    return meta;
  } catch {
    const fallback: TmdbMediaMeta = { posterPath: null, backdropPath: null };
    writeCachedTmdb(key, fallback);
    return fallback;
  }
}


function resolveIsLightTheme(themeProp?: 'light' | 'dark'): boolean {
  if (themeProp === 'light') return true;
  if (themeProp === 'dark') return false;
  if (typeof window !== 'undefined') {
    try {
      const mode = localStorage.getItem('cinestream_theme_mode');
      const val = localStorage.getItem('cinestream_theme_value');
      if (mode === 'manual' && (val === 'light' || val === 'dark')) {
        return val === 'light';
      }
    } catch {
      // ignore storage errors
    }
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

const FILTER_TYPES: Array<'all' | ArticleType> = [
  'all',
  'review',
  'list',
  'guide',
  'radar',
  'essay',
];

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(
    /(!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g
  );

  return tokens.map((token, idx) => {
    const imgMatch = token.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      return (
        <img
          key={idx}
          src={imgMatch[2]}
          alt={imgMatch[1]}
          loading="lazy"
          className="my-4 w-full rounded-xl border border-white/10 object-cover max-h-[460px]"
        />
      );
    }

    const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const url = linkMatch[2];
      const isInternal = url.includes('cinestream.com.mx/ficha/');
      return (
        <a
          key={idx}
          href={url}
          target={isInternal ? undefined : '_blank'}
          rel={isInternal ? undefined : 'noopener noreferrer'}
          className={
            isInternal
              ? 'inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 font-medium text-amber-300 hover:bg-amber-500/25 transition'
              : 'text-amber-400 underline underline-offset-2 hover:text-amber-300'
          }
        >
          {linkMatch[1]}
          <span className="text-xs opacity-75">↗</span>
        </a>
      );
    }

    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }

    if (token.startsWith('*') && token.endsWith('*')) {
      return (
        <em key={idx} className="italic text-zinc-200">
          {token.slice(1, -1)}
        </em>
      );
    }

    return token;
  });
}

function MarkdownBody({ content, isLight = false }: { content: string; isLight?: boolean }) {
  const blocks = content.split(/\r?\n\r?\n+/);

  return (
    <div className={`space-y-5 leading-relaxed text-[15px] sm:text-base ${isLight ? "text-zinc-800" : "text-zinc-200"}`}>
      {blocks.map((rawBlock, i) => {
        const block = rawBlock.trim();
        if (!block) return null;

        if (block.startsWith('### ')) {
          return (
            <h3 key={i} className={`text-lg font-semibold pt-2 ${isLight ? "text-amber-700" : "text-amber-300"}`}>
              {renderInline(block.slice(4))}
            </h3>
          );
        }
        const trimmedBlock = block.trim();
        if (!trimmedBlock || trimmedBlock === '##' || trimmedBlock === '>') return null;
        if (block.startsWith('## ')) {
          return (
            <h2
              key={i}
              className="text-xl sm:text-2xl font-bold text-white pt-4 border-b border-white/10 pb-1.5"
            >
              {renderInline(block.slice(3))}
            </h2>
          );
        }
        if (block.startsWith('# ')) {
          return (
            <h2 key={i} className={`text-2xl sm:text-3xl font-bold pt-4 ${isLight ? "text-zinc-950" : "text-white"}`}>
              {renderInline(block.slice(2))}
            </h2>
          );
        }

        if (block.startsWith('> ')) {
          return (
            <blockquote
              key={i}
              className={`border-l-4 border-amber-500/70 px-4 py-3 rounded-r-xl italic ${isLight ? "bg-amber-50 text-zinc-700" : "bg-zinc-900/60 text-zinc-300"}`}
            >
              {renderInline(block.replace(/^>\s?/gm, ''))}
            </blockquote>
          );
        }

        const lines = block.split(/\r?\n/);
        const isList = lines.every((l) => /^[-*]\s+/.test(l.trim()));
        if (isList) {
          return (
            <ul key={i} className={`list-disc pl-6 space-y-1.5 ${isLight ? "text-zinc-800" : "text-zinc-200"}`}>
              {lines.map((line, li) => (
                <li key={li}>{renderInline(line.trim().replace(/^[-*]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={i} className="whitespace-pre-line">
            {renderInline(block)}
          </p>
        );
      })}
    </div>
  );
}

export default function EditorialPage({
  activeSlug,
  onSelectSlug,
  onOpenEditor,
  theme,
}: EditorialPageProps) {
  const [selectedType, setSelectedType] = useState<'all' | ArticleType>('all');

  const isLight = resolveIsLightTheme(theme);
  const articles = useMemo(() => getAllArticles(false), []);

  const [mediaBySlug, setMediaBySlug] = useState<Record<string, TmdbMediaMeta>>({});

  useEffect(() => {
    let active = true;
    const targets = articles.filter((a) => Array.isArray(a.tmdbIds) && a.tmdbIds.length > 0);
    if (targets.length === 0) return;

    Promise.all(
      targets.map(async (article) => {
        const id = article.tmdbIds![0];
        const meta = await fetchTmdbMeta(id, article.region || 'MX');
        return [article.slug, meta] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setMediaBySlug((prev) => {
        const next = { ...prev };
        for (const [slug, meta] of entries) {
          next[slug] = meta;
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [articles]);

  const activeArticle = useMemo(() => {
    if (!activeSlug) return null;
    return articles.find((a) => a.slug === activeSlug) ?? null;
  }, [activeSlug, articles]);

  const filteredArticles = useMemo(() => {
    if (selectedType === 'all') return articles;
    return articles.filter((a) => a.type === selectedType);
  }, [articles, selectedType]);

  if (activeArticle) {
    return (
      <div className={`min-h-screen transition-colors ${isLight ? "bg-zinc-50 text-zinc-900" : "bg-[#09090b] text-zinc-100"}`}>
      <article className="max-w-3xl mx-auto px-4 sm:px-6 pt-24 pb-16 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <button
            type="button"
            onClick={() => onSelectSlug(null)}
            className="text-sm font-medium text-amber-400 hover:text-amber-300"
          >
            ← Volver a Editorial
          </button>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="px-2.5 py-1 rounded-full bg-zinc-900 border border-white/10 text-amber-300">
              {ARTICLE_TYPE_LABELS[activeArticle.type] ?? activeArticle.category}
            </span>
            <span>{activeArticle.region}</span>
            {activeArticle.date && <span>• {activeArticle.date}</span>}
            {typeof activeArticle.rating === 'number' && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                ★ {activeArticle.rating}/10
              </span>
            )}
          </div>
        </div>

                {(() => {
          const activeMedia = mediaBySlug[activeArticle.slug];
          const heroImg =
            toTmdbImageUrl(activeMedia?.backdropPath, 'w1280') ||
            toTmdbImageUrl(activeMedia?.posterPath, 'w780') ||
            extractFirstMarkdownImage(activeArticle.body);
          const posterImg = toTmdbImageUrl(activeMedia?.posterPath, 'w500');
          const primaryId = activeArticle.tmdbIds?.[0];
          const fichaHref = primaryId ? `/ficha/movie-${primaryId}` : null;

          if (!heroImg && !posterImg && !fichaHref) return null;

          return (
            <div className={`relative overflow-hidden rounded-2xl border ${isLight ? "bg-white border-zinc-200 text-zinc-900" : "bg-zinc-900/90 border-white/10 text-zinc-100"}`}>
              {heroImg && (
                <div className="relative h-56 sm:h-72 w-full">
                  <img
                    src={heroImg}
                    alt={activeArticle.title}
                    className="h-full w-full object-cover opacity-55"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-t ${isLight ? "from-white via-white/60 to-transparent" : "from-zinc-950 via-zinc-950/50 to-transparent"}`} />
                </div>
              )}
              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end gap-4 p-5 -mt-16 sm:-mt-20">
                {posterImg && (
                  <img
                    src={posterImg}
                    alt={activeMedia?.title || activeArticle.title}
                    className="w-24 sm:w-28 rounded-xl border border-white/15 shadow-2xl object-cover shrink-0"
                  />
                )}
                <div className="flex-1 space-y-2">
                  {activeMedia?.title && (
                    <p className={`text-xs uppercase tracking-wider font-semibold ${isLight ? "text-amber-700" : "text-amber-300"}`}>
                      Ficha vinculada: {activeMedia.title}
                    </p>
                  )}
                  {fichaHref && (
                    <a
                      href={fichaHref}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition"
                    >
                      Ver ficha en CineStream ↗
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

<header className="space-y-3">
          <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight ${isLight ? "text-zinc-950" : "text-white"}`}>
            {activeArticle.title}
          </h1>
          {activeArticle.excerpt && (
            <p className="text-lg text-zinc-300 leading-relaxed italic">
              {activeArticle.excerpt}
            </p>
          )}
        </header>

        <div className={`rounded-2xl border p-6 sm:p-8 shadow-xl ${isLight ? "bg-white border-zinc-200 text-zinc-800" : "bg-zinc-900/70 border-white/10 text-zinc-100"}`}>
          <MarkdownBody content={activeArticle.body} isLight={isLight} />
        </div>

        {activeArticle.links && activeArticle.links.length > 0 && (
          <section className="rounded-2xl bg-zinc-900/60 border border-white/10 p-5 space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
              Enlaces relacionados
            </h3>
            <div className="flex flex-wrap gap-2.5">
              {activeArticle.links.map((link, idx) => (
                <a
                  key={`${link.url}-${idx}`}
                  href={link.url}
                  target={link.kind === 'ficha' ? undefined : '_blank'}
                  rel={link.kind === 'ficha' ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition"
                >
                  {link.label} <span>↗</span>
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
    <div className={`min-h-screen transition-colors ${isLight ? "bg-zinc-50 text-zinc-900" : "bg-[#09090b] text-zinc-100"}`}>
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-16 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs uppercase tracking-[0.2em] text-amber-400 font-semibold">
            Revista CineStream
          </p>
          <h1 className={`text-3xl sm:text-4xl font-bold tracking-tight ${isLight ? "text-zinc-950" : "text-white"}`}>
            Editorial
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 max-w-2xl">
            Reseñas originales, listas curadas, guías de streaming y radar de estrenos.
          </p>
        </div>

        {onOpenEditor && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition"
          >
            Abrir editor
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTER_TYPES.map((key) => {
          const active = selectedType === key;
          const label = key === 'all' ? 'Todos' : ARTICLE_TYPE_LABELS[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedType(key)}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition ${
                active
                  ? 'bg-amber-500 text-zinc-950 border-amber-400'
                  : 'bg-zinc-900/80 text-zinc-300 border-white/10 hover:border-white/25 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {filteredArticles.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-10 text-center space-y-2">
          <p className="text-base font-medium text-zinc-200">
            Todavía no hay artículos publicados en esta categoría.
          </p>
          <p className="text-sm text-zinc-400">
            Revisa en <code className="text-amber-300">/admin/editor</code> que el artículo tenga{' '}
            <code className="text-amber-300">draft: false</code> y que el deploy de Vercel haya terminado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredArticles.map((article) => (
            <button
              key={article.slug}
              type="button"
              onClick={() => onSelectSlug(article.slug)}
              className={`text-left group rounded-2xl border p-5 flex flex-col justify-between gap-4 transition ${isLight ? "border-zinc-200 bg-white hover:border-amber-500/60 shadow-sm" : "border-white/10 bg-zinc-900/75 hover:bg-zinc-900 hover:border-amber-400/40"}`}
            >
                            {(() => {
                const media = mediaBySlug[article.slug];
                const cardCover =
                  toTmdbImageUrl(media?.backdropPath, 'w780') ||
                  toTmdbImageUrl(media?.posterPath, 'w500') ||
                  extractFirstMarkdownImage(article.body);
                if (!cardCover) return null;
                return (
                  <div className="-mx-5 -mt-5 mb-3 h-40 overflow-hidden rounded-t-2xl border-b border-white/10 bg-zinc-950">
                    <img
                      src={cardCover}
                      alt={article.title}
                      loading="lazy"
                      className="h-full w-full object-cover group-hover:scale-[1.03] transition duration-300"
                    />
                  </div>
                );
              })()}

<div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-amber-300">
                    {ARTICLE_TYPE_LABELS[article.type] ?? article.category}
                  </span>
                  <span>{article.region}</span>
                </div>
                <h2 className={`text-lg font-semibold transition line-clamp-2 ${isLight ? "text-zinc-900 group-hover:text-amber-600" : "text-white group-hover:text-amber-300"}`}>
                  {article.title}
                </h2>
                {article.excerpt && (
                  <p className="text-sm text-zinc-400 line-clamp-3 leading-relaxed">
                    {article.excerpt}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-500 pt-2 border-t border-white/5">
                <span>{article.date || 'Sin fecha'}</span>
                <span className="text-amber-400 group-hover:translate-x-0.5 transition">
                  Leer →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
    </div>
  );
}
