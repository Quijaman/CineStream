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

export function selectFeaturedRecentMovies(movies: HeroMovieSlide[], limit = 6): HeroMovieSlide[] {
  const isBlocked = (m: HeroMovieSlide) =>
    /\b(nfl|gameday|ufc|wwe|boxing|live|tonight|special)\b/i.test(String(m.title || ''));

  const pool = movies.filter((m) => !isBlocked(m));
  if (pool.length === 0) return [];

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const getDateMs = (m: HeroMovieSlide): number => {
    if (m.releaseDate) {
      const t = Date.parse(m.releaseDate);
      if (!Number.isNaN(t)) return t;
    }
    const y = Number(m.year ?? 0);
    if (y >= 1900) return Date.UTC(y, 6, 1);
    return 0;
  };

  const getQualityScore = (m: HeroMovieSlide): number => {
    const rt = Number(m.rtScore ?? 0);
    const cs = Number(m.csScore ?? 0);
    const anyM = m as unknown as { imdbRating?: number; voteAverage?: number };
    const imdb = Number(anyM.imdbRating ?? 0);
    const vote = Number(anyM.voteAverage ?? 0);
    if (rt > 0 || cs > 0) return rt + cs * 15;
    if (imdb > 0) return imdb * 10;
    if (vote > 0) return vote * 10;
    return 0;
  };

  const hasStrongReview = (m: HeroMovieSlide): boolean => {
    const rt = Number(m.rtScore ?? 0);
    const cs = Number(m.csScore ?? 0);
    const anyM = m as unknown as { imdbRating?: number; voteAverage?: number };
    const imdb = Number(anyM.imdbRating ?? 0);
    const vote = Number(anyM.voteAverage ?? 0);
    return rt >= 75 || cs >= 3.8 || imdb >= 7.5 || vote >= 7.5;
  };

  const hasDecentReview = (m: HeroMovieSlide): boolean => {
    const rt = Number(m.rtScore ?? 0);
    const cs = Number(m.csScore ?? 0);
    const anyM = m as unknown as { imdbRating?: number; voteAverage?: number };
    const imdb = Number(anyM.imdbRating ?? 0);
    const vote = Number(anyM.voteAverage ?? 0);
    return rt >= 65 || cs >= 3.4 || imdb >= 7.0 || vote >= 7.0;
  };

  const pickWindow = (days: number, predicate: (m: HeroMovieSlide) => boolean) => {
    const cutoff = now - days * dayMs;
    return pool
      .filter((m) => {
        const ms = getDateMs(m);
        return ms > 0 && ms >= cutoff && predicate(m);
      })
      .sort((a, b) => {
        const qDiff = getQualityScore(b) - getQualityScore(a);
        if (Math.abs(qDiff) >= 12) return qDiff;
        return getDateMs(b) - getDateMs(a);
      });
  };

  // 1) Ventana corta (6 meses) con reseña fuerte
  let selected = pickWindow(180, hasStrongReview);
  // 2) Ampliar a 1 año con reseña fuerte
  if (selected.length < limit) {
    const extra = pickWindow(365, hasStrongReview).filter((m) => !selected.some((s) => s.id === m.id));
    selected = [...selected, ...extra];
  }
  // 3) Ampliar a 2 años con reseña decente (cubre estrenos sin RT aún)
  if (selected.length < Math.min(4, limit)) {
    const extra = pickWindow(730, hasDecentReview).filter((m) => !selected.some((s) => s.id === m.id));
    selected = [...selected, ...extra];
  }
  // 4) Ampliar a 4 años con reseña fuerte
  if (selected.length < Math.min(3, limit)) {
    const extra = pickWindow(1460, hasStrongReview).filter((m) => !selected.some((s) => s.id === m.id));
    selected = [...selected, ...extra];
  }
  // 5) Último recurso: clásicos con RT >= 85 para no dejar el carrusel vacío
  if (selected.length === 0) {
    selected = pool
      .filter((m) => Number(m.rtScore ?? 0) >= 85)
      .sort((a, b) => getDateMs(b) - getDateMs(a));
  }

  return selected.slice(0, limit);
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
                  : 'inline-flex px-3 py-1 rounded-full font-semibold bg-rose-500/20 text-rose-200 border border-rose-400/40 backdrop-blur'
              }
            >
              {current.badge}
            </span>
            {current.year && <span className="text-zinc-300 font-medium">{current.year}</span>}
            {typeof current.rtScore === 'number' && current.rtScore > 0 && (
              <span className="text-rose-300 font-bold">RT {current.rtScore}%</span>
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
