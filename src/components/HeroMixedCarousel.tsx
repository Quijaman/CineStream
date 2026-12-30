import { useEffect, useMemo, useState } from 'react';
import { getAllArticles, type EditorialArticle } from '../lib/editorial';

export interface HeroMovieSlide {
  id: string;
  title: string;
  subtitle?: string;
  image: string;
  fallbackImage?: string;
  badge?: string;
  rtScore?: number;
  csScore?: number;
  year?: string | number;
  releaseDate?: string;
  href?: string;
  onOpen?: () => void;
}

interface HeroMixedCarouselProps {
  movies: HeroMovieSlide[];
  onOpenArticle?: (slug: string) => void;
  intervalMs?: number;
}

interface CombinedSlide {
  key: string;
  kind: 'movie' | 'editorial';
  title: string;
  subtitle: string;
  image: string;
  fallbackImage?: string;
  badge: string;
  rtScore?: number;
  csScore?: number;
  year?: string | number;
  tmdbIds?: Array<string | number>;
  href?: string;
  slug?: string;
  onOpen?: () => void;
}

const tmdbImageCache = new Map<string, string>();

function extractMarkdownImage(body?: string): string {
  if (!body) return '';
  const m = body.match(/!\[[^\]]*\]\(([^)\s]+)\)/);
  return m?.[1]?.trim() || '';
}

function resolveEditorialFallbackImage(art: EditorialArticle): string {
  const anyArt = art as unknown as {
    cover?: string;
    backdrop?: string;
    image?: string;
    heroImage?: string;
    body?: string;
    content?: string;
  };
  return (
    [anyArt.backdrop, anyArt.heroImage, anyArt.cover, anyArt.image, extractMarkdownImage(anyArt.body || anyArt.content)]
      .map((v) => (typeof v === 'string' ? v.trim() : ''))
      .find(Boolean) || ''
  );
}

function getReleaseTimestamp(m: HeroMovieSlide): number {
  if (m.releaseDate) {
    const t = Date.parse(m.releaseDate);
    if (!Number.isNaN(t)) return t;
  }
  const y = Number(m.year ?? 0);
  if (y > 0) return Date.UTC(y, 6, 1);
  return 0;
}

function hasGoodScore(m: HeroMovieSlide): boolean {
  const rt = Number(m.rtScore ?? 0);
  const cs = Number(m.csScore ?? 0);
  return rt >= 70 || cs >= 3.6;
}

function parseNum(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace('%', '').trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function parseScore(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const n = parseFloat(v.replace('%', '').trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function selectFeaturedRecentMovies(movies: HeroMovieSlide[], limit = 6): HeroMovieSlide[] {
  const MIN_COUNT = Math.min(3, limit);
  const DAY_MS = 24 * 60 * 60 * 1000;
  const now = Date.now();

  const isBlocked = (m: HeroMovieSlide) =>
    /\b(nfl|gameday|parade|ufc|wwe|boxing|live|tonight|special)\b/i.test(String(m.title || ''));

  const dateMs = (m: HeroMovieSlide): number => {
    if (m.releaseDate) {
      const t = Date.parse(m.releaseDate);
      if (!Number.isNaN(t)) return t;
    }
    const y = Number(m.year ?? 0);
    return y >= 1900 ? Date.UTC(y, 6, 1) : 0;
  };

  const rt = (m: HeroMovieSlide) => parseScore(m.rtScore);
  const cs = (m: HeroMovieSlide) => parseScore(m.csScore);
  const hasRtOrCs = (m: HeroMovieSlide, rtMin: number, csMin: number) =>
    rt(m) >= rtMin || cs(m) >= csMin;
  const rankScore = (m: HeroMovieSlide) => rt(m) + cs(m) * 15;

  const base = movies.filter((m) => m && !isBlocked(m));
  if (base.length === 0) return [];

  const picked: HeroMovieSlide[] = [];
  const pushUnique = (rows: HeroMovieSlide[]) => {
    for (const r of rows) {
      if (picked.length >= limit) break;
      if (!picked.some((x) => String(x.id) === String(r.id))) picked.push(r);
    }
  };

  // 1) Búsqueda escalonada hacia atrás con umbral alto (RT >= 75 o CS >= 3.8)
  for (const days of [183, 365, 730, 1825, 36500]) {
    const cutoff = now - days * DAY_MS;
    const rows = base
      .filter((m) => hasRtOrCs(m, 75, 3.8))
      .filter((m) => days === 36500 || (dateMs(m) > 0 && dateMs(m) >= cutoff && dateMs(m) <= now + 14 * DAY_MS))
      .sort((a, b) => {
        const diff = rankScore(b) - rankScore(a);
        return Math.abs(diff) >= 8 ? diff : dateMs(b) - dateMs(a);
      });
    pushUnique(rows);
    if (picked.length >= limit) return picked.slice(0, limit);
  }

  // 2) Completar mínimo 3 con RT >= 60 o CS >= 3.3
  if (picked.length < MIN_COUNT) {
    const mid = base
      .filter((m) => hasRtOrCs(m, 60, 3.3))
      .sort((a, b) => rankScore(b) - rankScore(a) || dateMs(b) - dateMs(a));
    pushUnique(mid);
  }

  // 3) Último respaldo para mínimo 3: cualquier título con RT > 0 o CS > 0
  if (picked.length < MIN_COUNT) {
    const anyRated = base
      .filter((m) => hasRtOrCs(m, 1, 0.1))
      .sort((a, b) => rankScore(b) - rankScore(a) || dateMs(b) - dateMs(a));
    pushUnique(anyRated);
  }

  return picked.slice(0, limit);
}
function getHeroBadgeClass(badge: string): string {
  const b = String(badge || '').toLowerCase();
  if (b.startsWith('editorial')) {
    return 'inline-flex px-3 py-1 rounded-full font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/40 backdrop-blur';
  }
  if (b.includes('cs') || b.includes('comunidad')) {
    return 'inline-flex px-3 py-1 rounded-full font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 backdrop-blur';
  }
  if (b.includes('radar') || b.includes('catálogo')) {
    return 'inline-flex px-3 py-1 rounded-full font-semibold bg-zinc-500/25 text-zinc-200 border border-zinc-400/35 backdrop-blur';
  }
  return 'inline-flex px-3 py-1 rounded-full font-semibold bg-rose-500/20 text-rose-200 border border-rose-400/40 backdrop-blur';
}

export function HeroMixedCarousel({ movies, onOpenArticle, intervalMs = 6500 }: HeroMixedCarouselProps) {
  const [index, setIndex] = useState(0);
  const [brokenKeys, setBrokenKeys] = useState<Record<string, boolean>>({});
  const [tmdbCovers, setTmdbCovers] = useState<Record<string, string>>({});
  const articles = useMemo(() => getAllArticles(false), []);

  const slides = useMemo<CombinedSlide[]>(() => {
    const curatedMovies = selectFeaturedRecentMovies(movies, 6);
    const movieSlides: CombinedSlide[] = curatedMovies.map((m) => ({
      key: 'mov-' + m.id,
      kind: 'movie',
      title: m.title,
      subtitle: m.subtitle || 'Destacada en el catálogo de CineStream.',
      image: m.image,
      fallbackImage: m.fallbackImage,
      badge: m.badge || 'Mejor reseñada',
      rtScore: m.rtScore,
      csScore: m.csScore,
      year: m.year,
      href: m.href,
      onOpen: m.onOpen,
    }));

    const edSlides: CombinedSlide[] = articles.slice(0, 5).map((art) => {
      const anyArt = art as unknown as { excerpt?: string; date?: string; tmdbIds?: Array<string | number> };
      const firstId = Array.isArray(anyArt.tmdbIds) ? String(anyArt.tmdbIds[0] || '').trim() : '';
      return {
        key: 'ed-' + art.slug,
        kind: 'editorial',
        title: art.title,
        subtitle: anyArt.excerpt || 'Artículo original en la revista CineStream.',
        image: (firstId && tmdbCovers[firstId]) || '',
        fallbackImage: '',
        badge: 'Editorial · ' + (art.region || 'MX'),
        year: anyArt.date ? String(anyArt.date).slice(0, 4) : undefined,
        tmdbIds: anyArt.tmdbIds,
        href: '/editorial/' + art.slug,
        slug: art.slug,
      };
    });

    if (edSlides.length === 0) return movieSlides;
    const mixed: CombinedSlide[] = [];
    const maxLen = Math.max(movieSlides.length, edSlides.length);
    for (let i = 0; i < maxLen; i++) {
      if (movieSlides[i]) mixed.push(movieSlides[i]);
      if (edSlides[i]) mixed.push(edSlides[i]);
    }
    return mixed;
  }, [movies, articles, tmdbCovers]);

  useEffect(() => {
    const idsToFetch = Array.from(
      new Set(
        articles
          .map((art) => {
            const ids = (art as unknown as { tmdbIds?: Array<string | number> }).tmdbIds;
            return Array.isArray(ids) ? String(ids[0] || '').trim() : '';
          })
          .filter((id) => /^\d+$/.test(id) && !tmdbImageCache.has(id))
      )
    );
    if (idsToFetch.length === 0) return;

    let cancelled = false;
    Promise.all(
      idsToFetch.map(async (id) => {
        try {
          const res = await fetch('/api/details?id=' + encodeURIComponent(id) + '&mediaType=movie&region=MX');
          if (!res.ok) return;
          const data = await res.json();
          const path = data?.backdrop_path || data?.poster_path;
          if (path) {
            const url = 'https://image.tmdb.org/t/p/' + (data?.backdrop_path ? 'w1280' : 'w780') + path;
            tmdbImageCache.set(id, url);
          }
        } catch {}
      })
    ).then(() => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      tmdbImageCache.forEach((v, k) => {
        next[k] = v;
      });
      setTmdbCovers((prev) => ({ ...prev, ...next }));
    });

    return () => {
      cancelled = true;
    };
  }, [articles]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const id = window.setInterval(() => setIndex((prev) => (prev + 1) % slides.length), intervalMs);
    return () => window.clearInterval(id);
  }, [slides.length, intervalMs]);

  if (slides.length === 0) return null;
  const current = slides[index % slides.length];
  const imgSrc = brokenKeys[current.key] ? current.fallbackImage || '' : current.image;

  const handlePrimaryClick = () => {
    if (current.kind === 'editorial' && current.slug && onOpenArticle) {
      onOpenArticle(current.slug);
      return;
    }
    if (current.onOpen) {
      current.onOpen();
      return;
    }
    if (current.href) {
      window.history.pushState({}, '', current.href);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  return (
    <section className="relative w-full h-[360px] sm:h-[440px] rounded-2xl overflow-hidden border border-white/10 bg-zinc-950 shadow-2xl">
      {imgSrc ? (
        <img
          src={imgSrc}
          alt={current.title}
          onError={() => {
            setBrokenKeys((prev) => (prev[current.key] ? prev : { ...prev, [current.key]: true }));
          }}
          className="h-full w-full object-cover transition-all duration-500"
        />
      ) : (
        <div className="h-full w-full bg-gradient-to-br from-zinc-900 via-neutral-950 to-amber-900/35" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={
                current.kind === 'editorial'
                  ? 'inline-flex px-3 py-1 rounded-full font-semibold bg-amber-400 text-zinc-950'
                  : getHeroBadgeClass(current.badge)
              }
            >
              {current.badge}
            </span>
            {current.year && <span className="text-zinc-300 font-medium">{current.year}</span>}
            {typeof current.rtScore === 'number' && current.rtScore > 0 && (
              <span className="text-rose-300 font-bold">RT {current.rtScore}%</span>
            )}
            {typeof current.csScore === 'number' && current.csScore > 0 && (
              <span className="text-emerald-300 font-bold">CS ★ {current.csScore.toFixed(1)}</span>
            )}
            {typeof current.csScore === 'number' && current.csScore > 0 && (
              <span className="text-indigo-300 font-semibold">CS ★ {current.csScore}</span>
            )}
          </div>
          <h2 className="text-2xl sm:text-4xl font-bold text-white tracking-tight">{current.title}</h2>
          <p className="text-sm sm:text-base text-zinc-200 line-clamp-2">{current.subtitle}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIndex((p) => (p - 1 + slides.length) % slides.length)}
            className="px-3 py-2 rounded-xl bg-black/60 text-white border border-white/15 hover:bg-black/80"
          >
            ←
          </button>
          <button
            type="button"
            onClick={handlePrimaryClick}
            className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-semibold"
          >
            {current.kind === 'editorial' ? 'Leer artículo →' : 'Ver ficha →'}
          </button>
          <button
            type="button"
            onClick={() => setIndex((p) => (p + 1) % slides.length)}
            className="px-3 py-2 rounded-xl bg-black/60 text-white border border-white/15 hover:bg-black/80"
          >
            →
          </button>
        </div>
      </div>
      <div className="absolute top-4 right-4 flex items-center gap-1.5">
        {slides.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-label={'Slide ' + (i + 1)}
            onClick={() => setIndex(i)}
            className={
              i === index % slides.length
                ? 'h-2 w-6 rounded-full bg-amber-400 transition-all'
                : 'h-2 w-2 rounded-full bg-white/40 hover:bg-white/70 transition-all'
            }
          />
        ))}
      </div>
    </section>
  );
}
