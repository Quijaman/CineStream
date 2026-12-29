import { useEffect, useMemo, useState } from 'react';
import { getAllArticles, type EditorialArticle } from '../lib/editorial';

export interface HeroMovieSlide {
  id: string;
  title: string;
  subtitle?: string;
  image: string;
  badge?: string;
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
  badge: string;
  href?: string;
  slug?: string;
  onOpen?: () => void;
}

function buildEditorialSlides(articles: EditorialArticle[]): CombinedSlide[] {
  return articles.slice(0, 5).map((art) => {
    const anyArt = art as unknown as { cover?: string; backdrop?: string; excerpt?: string; date?: string };
    const img = anyArt.backdrop || anyArt.cover || '/og-cinestream.jpg';
    return {
      key: 'ed-' + art.slug,
      kind: 'editorial' as const,
      title: art.title,
      subtitle: anyArt.excerpt || 'Artículo original en la revista CineStream.',
      image: img,
      badge: 'Editorial · ' + (art.region || 'MX'),
      href: '/editorial/' + art.slug,
      slug: art.slug,
    };
  });
}

export function HeroMixedCarousel({ movies, onOpenArticle, intervalMs = 6500 }: HeroMixedCarouselProps) {
  const [index, setIndex] = useState(0);
  const articles = useMemo(() => getAllArticles(false), []);

  const slides = useMemo<CombinedSlide[]>(() => {
    const movieSlides: CombinedSlide[] = movies.map((m) => ({
      key: 'mov-' + m.id,
      kind: 'movie',
      title: m.title,
      subtitle: m.subtitle || 'Destacada en el catálogo de CineStream.',
      image: m.image,
      badge: m.badge || 'Destacada',
      href: m.href,
      onOpen: m.onOpen,
    }));
    const edSlides = buildEditorialSlides(articles);
    if (edSlides.length === 0) return movieSlides;
    const mixed: CombinedSlide[] = [];
    const maxLen = Math.max(movieSlides.length, edSlides.length);
    for (let i = 0; i < maxLen; i++) {
      if (movieSlides[i]) mixed.push(movieSlides[i]);
      if (edSlides[i]) mixed.push(edSlides[i]);
    }
    return mixed;
  }, [movies, articles]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const id = window.setInterval(() => setIndex((prev) => (prev + 1) % slides.length), intervalMs);
    return () => window.clearInterval(id);
  }, [slides.length, intervalMs]);

  if (slides.length === 0) return null;
  const current = slides[index % slides.length];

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
    <section className='relative w-full h-[360px] sm:h-[440px] rounded-2xl overflow-hidden border border-white/10 bg-zinc-950 shadow-2xl'>
      <img src={current.image} alt={current.title} className='h-full w-full object-cover transition-all duration-500' />
      <div className='absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/60 to-transparent' />
      <div className='absolute inset-x-0 bottom-0 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4'>
        <div className='space-y-2 max-w-2xl'>
          <span className={current.kind === 'editorial' ? 'inline-flex px-3 py-1 rounded-full text-xs font-semibold bg-amber-400 text-zinc-950' : 'inline-flex px-3 py-1 rounded-full text-xs font-semibold bg-white/15 text-white backdrop-blur'}>
            {current.badge}
          </span>
          <h2 className='text-2xl sm:text-4xl font-bold text-white tracking-tight'>{current.title}</h2>
          <p className='text-sm sm:text-base text-zinc-200 line-clamp-2'>{current.subtitle}</p>
        </div>
        <div className='flex items-center gap-2 shrink-0'>
          <button type='button' onClick={() => setIndex((p) => (p - 1 + slides.length) % slides.length)} className='px-3 py-2 rounded-xl bg-black/60 text-white border border-white/15 hover:bg-black/80'>←</button>
          <button type='button' onClick={handlePrimaryClick} className='px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 text-sm font-semibold'>
            {current.kind === 'editorial' ? 'Leer artículo →' : 'Ver ficha →'}
          </button>
          <button type='button' onClick={() => setIndex((p) => (p + 1) % slides.length)} className='px-3 py-2 rounded-xl bg-black/60 text-white border border-white/15 hover:bg-black/80'>→</button>
        </div>
      </div>
      <div className='absolute top-4 right-4 flex items-center gap-1.5'>
        {slides.map((s, i) => (
          <button key={s.key} type='button' aria-label={'Slide ' + (i + 1)} onClick={() => setIndex(i)} className={i === index % slides.length ? 'h-2 w-6 rounded-full bg-amber-400 transition-all' : 'h-2 w-2 rounded-full bg-white/40 hover:bg-white/70 transition-all'} />
        ))}
      </div>
    </section>
  );
}
