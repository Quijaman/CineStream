import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Film, Tv, Flame, Trophy, Sparkles, Search, Subtitles, ExternalLink,
  Award, Star, Calendar, MessageSquareQuote, CheckCircle2, DollarSign,
  Gift, X, Loader2, ChevronRight, Play, SlidersHorizontal,
} from 'lucide-react';
import { MediaItem, SubdivxItem, SocialHighlight } from './types';
import { AdBanner } from './components/AdBanner';
import { LegalModal, LegalDocKey } from './components/LegalModal';
import { buildAffiliateActions } from './utils/affiliateLinks';

const MOVIE_GENRES = [
  { id: '', label: 'Todos los géneros' },
  { id: '35', label: 'Comedia' },
  { id: '18', label: 'Drama' },
  { id: '28', label: 'Acción' },
  { id: '878', label: 'Ciencia Ficción' },
  { id: '27', label: 'Terror' },
  { id: '53', label: 'Suspenso' },
  { id: '16', label: 'Animación' },
  { id: '99', label: 'Documental' },
  { id: '80', label: 'Crimen' },
];

const TV_GENRES = [
  { id: '', label: 'Todos los géneros' },
  { id: '35', label: 'Comedia' },
  { id: '18', label: 'Drama' },
  { id: '10759', label: 'Acción y Aventura' },
  { id: '10765', label: 'Sci-Fi y Fantasía' },
  { id: '80', label: 'Crimen' },
  { id: '9648', label: 'Misterio' },
  { id: '16', label: 'Animación' },
  { id: '99', label: 'Documental' },
];

export default function App() {
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [tab, setTab] = useState<'newest' | 'popular' | 'top_rated' | 'discover'>('newest');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [access, setAccess] = useState('');
  const [certifiedOnly, setCertifiedOnly] = useState(false);

  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [socialHighlights, setSocialHighlights] = useState<any[]>([]);
  const [subs, setSubs] = useState<SubdivxItem[]>([]);
  const [subSearchUrl, setSubSearchUrl] = useState('');
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [social, setSocial] = useState<SocialHighlight | null>(null);
  const [loadingSocial, setLoadingSocial] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 450);
    return () => clearTimeout(timer);
  }, [query]);

  const fetchCatalog = useCallback(
    async (targetPage: number, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          mediaType,
          tab,
          query: debouncedQuery,
          genre,
          yearFrom,
          yearTo,
          access,
          certifiedOnly: String(certifiedOnly),
          page: String(targetPage),
        });

        const res = await fetch(`/api/catalog?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error cargando datos');

        setItems((prev) => (append ? [...prev, ...(data.results || [])] : data.results || []));
        setPage(data.page || 1);
        setTotalPages(data.totalPages || 1);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [mediaType, tab, debouncedQuery, genre, yearFrom, yearTo, access, certifiedOnly]
  );

  useEffect(() => {
    fetchCatalog(1, false);
  }, [fetchCatalog]);

  const heroItem = useMemo(() => {
    if (!items.length || debouncedQuery.trim()) return null;
    return items.find((it) => Boolean(it.backdrop || it.poster)) || items[0];
  }, [items, debouncedQuery]);

  const openDetails = async (item: MediaItem) => {
    setSelected(item);
    setSubs([]);
    setSocial(null);
    setSocialHighlights([]);
    setLoadingSubs(true);
    setLoadingSocial(true);

    fetch(`/api/subdivx?q=${encodeURIComponent(item.originalTitle)}&year=${item.year}`)
      .then((r) => r.json())
      .then((d) => {
        setSubs(d.results || []);
        setSubSearchUrl(
          d.searchUrl || `https://www.subdivx.com/index.php?accion=5&buscar=${encodeURIComponent(item.originalTitle)}`
        );
      })
      .finally(() => setLoadingSubs(false));

    fetch(`/api/social?id=${item.id}&title=${encodeURIComponent(item.originalTitle)}&year=${item.year}&mediaType=${item.mediaType}`)
      .then((r) => r.json())
      .then((d) => {
        setSocial(d.highlight || null);
        setSocialHighlights(Array.isArray(d.highlights) ? d.highlights : (d.highlight ? [d.highlight] : []));
      })
      .finally(() => setLoadingSocial(false));
  };

  const renderAccessBadge = (model: MediaItem['accessModel']) => {
    switch (model) {
      case 'free':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
            <Gift className="w-3 h-3" /> Gratis
          </span>
        );
      case 'flatrate':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-medium text-sky-300 border border-sky-500/30">
            <CheckCircle2 className="w-3 h-3" /> Suscripción
          </span>
        );
      case 'rent':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-300 border border-amber-500/30">
            <DollarSign className="w-3 h-3" /> Renta / Compra
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-zinc-800/90 px-2.5 py-0.5 text-[11px] text-zinc-400 border border-white/5">
            Sin plataforma MX
          </span>
        );
    }
  };

  const genresList = mediaType === 'movie' ? MOVIE_GENRES : TV_GENRES;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-20 selection:bg-rose-500/30 selection:text-rose-200">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-zinc-950/75 backdrop-blur-xl">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-rose-500 via-rose-600 to-orange-500 flex items-center justify-center font-bold text-white shadow-lg shadow-rose-600/25">
              CS
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight leading-none text-white">
                CineStream
              </h1>
              <p className="text-[11px] text-zinc-400 hidden md:block mt-0.5">
                Rotten Tomatoes · Streaming México · Subdivx
              </p>
            </div>
          </div>

          <div className="flex items-center bg-zinc-900/90 p-1 rounded-full border border-white/10 shrink-0">
            <button
              onClick={() => { setMediaType('movie'); setGenre(''); }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                mediaType === 'movie'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" /> Películas
            </button>
            <button
              onClick={() => { setMediaType('tv'); setGenre(''); }}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition ${
                mediaType === 'tv'
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Tv className="w-3.5 h-3.5" /> Series
            </button>
          </div>

          <div className="relative w-40 sm:w-64 lg:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar título o título original..."
              className="w-full bg-zinc-900/90 border border-white/10 rounded-full pl-9 pr-4 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500/40 transition"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {heroItem && !loading && (
          <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-zinc-900 min-h-[260px] sm:min-h-[320px] flex items-end shadow-2xl">
            {(heroItem.backdrop || heroItem.poster) && (
              <img
                src={heroItem.backdrop || heroItem.poster || ''}
                alt={heroItem.title}
                className="absolute inset-0 w-full h-full object-cover object-center opacity-45 scale-[1.01]"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-zinc-950 via-zinc-950/80 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-zinc-950/30" />

            <div className="relative z-10 p-6 sm:p-8 max-w-2xl space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold">
                  Destacado del catálogo
                </span>
                <span className="text-zinc-300 font-medium">{heroItem.year}</span>
                <span className="text-rose-400 font-semibold">RT {heroItem.rtScore}%</span>
                <span className="text-amber-400 font-semibold inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400" /> {heroItem.imdbRating}
                </span>
              </div>

              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {heroItem.title}
                </h2>
                {heroItem.originalTitle && heroItem.originalTitle !== heroItem.title && (
                  <p className="text-xs sm:text-sm text-zinc-400 italic mt-0.5">
                    Título original: {heroItem.originalTitle}
                  </p>
                )}
              </div>

              <p className="text-xs sm:text-sm text-zinc-300 line-clamp-2 sm:line-clamp-3 leading-relaxed">
                {heroItem.overview}
              </p>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => openDetails(heroItem)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold transition shadow-lg"
                >
                  <Play className="w-3.5 h-3.5 fill-zinc-950" /> Ver ficha, reseñas y subtítulos
                </button>
                {renderAccessBadge(heroItem.accessModel)}
              </div>
            </div>
          </section>
        )}

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {[
            { id: 'newest', label: 'Recién llegadas (2 meses)', icon: Sparkles },
            { id: 'popular', label: 'Top Popular Hoy', icon: Flame },
            { id: 'top_rated', label: 'Top Histórico', icon: Trophy },
            { id: 'discover', label: 'Catálogo Completo (1920–2026)', icon: Calendar },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap transition border ${
                  active
                    ? 'bg-gradient-to-r from-rose-600 to-orange-600 border-rose-500/70 text-white shadow-lg shadow-rose-600/20'
                    : 'bg-zinc-900/80 border-white/10 text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <section className="bg-zinc-900/60 p-4 rounded-2xl border border-white/10 space-y-3">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <SlidersHorizontal className="w-3.5 h-3.5 text-rose-400" /> Filtros avanzados
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Género</label>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
              >
                {genresList.map((g) => (
                  <option key={g.id} value={g.id}>{g.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Modelo de Acceso (MX)</label>
              <select
                value={access}
                onChange={(e) => setAccess(e.target.value)}
                className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
              >
                <option value="">Todos los modelos</option>
                <option value="free">Gratis / Con anuncios</option>
                <option value="flatrate">Incluido en Suscripción</option>
                <option value="rent">Renta o Compra Digital</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Desde año</label>
              <input
                type="number" min="1920" max="2026" placeholder="Ej. 1990"
                value={yearFrom} onChange={(e) => setYearFrom(e.target.value)}
                className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Hasta año</label>
              <input
                type="number" min="1920" max="2026" placeholder="Ej. 2026"
                value={yearTo} onChange={(e) => setYearTo(e.target.value)}
                className="w-full bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-end">
              <button
                onClick={() => setCertifiedOnly(!certifiedOnly)}
                className={`w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-medium border transition ${
                  certifiedOnly
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                    : 'bg-zinc-950 border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                <Award className="w-4 h-4" /> Certified Fresh
              </button>
            </div>

            <div className="flex items-end">
              <button
                onClick={() => { setGenre(''); setAccess(''); setYearFrom(''); setYearTo(''); setCertifiedOnly(false); setQuery(''); }}
                className="w-full py-2 px-3 rounded-xl text-xs text-zinc-400 hover:text-white bg-zinc-950 border border-white/10 transition"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        </section>

        <AdBanner slotId="1000000001" format="horizontal" />

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">{error}</div>
        )}

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-2xl bg-zinc-900/80 border border-white/5 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 rounded-3xl bg-zinc-900/50 border border-white/10 text-center space-y-3">
            <p className="text-sm font-semibold text-zinc-200">No se encontraron títulos con estos filtros</p>
            <p className="text-xs text-zinc-400">Prueba limpiando el rango de años, el género o el texto de búsqueda.</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-5">
              {items.map((item, idx) => (
                <article
                  key={`${item.id}-${idx}`}
                  onClick={() => openDetails(item)}
                  className="group cursor-pointer rounded-2xl bg-zinc-900/70 border border-white/10 overflow-hidden hover:border-rose-500/40 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/50 transition-all duration-300 flex flex-col"
                >
                  <div className="relative aspect-[2/3] bg-zinc-950 overflow-hidden">
                    {item.poster ? (
                      <img
                        src={item.poster}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600 text-xs p-4 text-center">
                        {item.title}
                      </div>
                    )}

                    {(tab === 'popular' || tab === 'top_rated') && idx < 10 && (
                      <div className="absolute top-2.5 left-2.5 h-7 w-7 rounded-full bg-black/80 backdrop-blur-md border border-white/20 flex items-center justify-center text-xs font-bold text-white">
                        #{idx + 1}
                      </div>
                    )}

                    {item.certifiedFresh && (
                      <div className="absolute top-2.5 right-2.5 bg-amber-500 text-zinc-950 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 shadow">
                        <Award className="w-3 h-3" /> Fresh
                      </div>
                    )}

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-transparent p-3 pt-10 flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span className="text-rose-400">RT {item.rtScore}%</span>
                        <span className="text-amber-400 flex items-center gap-0.5">
                          <Star className="w-3 h-3 fill-amber-400" /> {item.imdbRating}
                        </span>
                      </div>
                      <span className="text-[11px] text-zinc-300 font-medium">{item.year}</span>
                    </div>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                    <div>
                      <h2 className="text-sm font-semibold text-white line-clamp-1 group-hover:text-rose-400 transition">
                        {item.title}
                      </h2>
                      {item.originalTitle && item.originalTitle !== item.title && (
                        <p className="text-[11px] text-zinc-400 italic line-clamp-1 mt-0.5">
                          {item.originalTitle}
                        </p>
                      )}
                      <p className="text-xs text-zinc-400 line-clamp-2 mt-1">{item.overview}</p>
                    </div>

                    <div className="pt-2 border-t border-white/5 flex items-center justify-between gap-2">
                      {renderAccessBadge(item.accessModel)}
                      <span className="text-[11px] text-zinc-400 truncate max-w-[115px]">
                        {item.providers.free[0] || item.providers.flatrate[0] || item.providers.rent[0] || 'Ver ficha'}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {page < totalPages && (
              <div className="flex justify-center pt-6">
                <button
                  onClick={() => fetchCatalog(page + 1, true)}
                  disabled={loadingMore}
                  className="flex items-center gap-2 px-6 py-3 rounded-full bg-white text-zinc-950 font-semibold text-xs hover:bg-zinc-200 transition disabled:opacity-50 shadow-lg"
                >
                  {loadingMore ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Cargando más títulos...</>
                  ) : (
                    <>Cargar más resultados <ChevronRight className="w-4 h-4" /></>
                  )}
                </button>
              </div>
            )}
          </>
        )}

        <AdBanner slotId="1000000002" format="auto" />

        <footer className="mt-12 border-t border-white/10 pt-8 text-xs text-zinc-400 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>CineStream · Información de catálogo y disponibilidad orientativa.</p>
          <div className="flex items-center gap-4">
            <button onClick={() => setLegalDoc('privacidad')} className="hover:text-white transition">Privacidad</button>
            <button onClick={() => setLegalDoc('terminos')} className="hover:text-white transition">Términos</button>
            <button onClick={() => setLegalDoc('cookies')} className="hover:text-white transition">Cookies</button>
          </div>
        </footer>
      </main>

      {selected && (
        <div
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl rounded-3xl bg-zinc-900 border border-white/15 overflow-hidden shadow-2xl my-8"
          >
            <div className="relative h-56 sm:h-64 bg-zinc-950">
              {selected.backdrop && (
                <img
                  src={selected.backdrop}
                  alt={selected.title}
                  className="w-full h-full object-cover opacity-50"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/50 to-transparent" />
              <button
                onClick={() => setSelected(null)}
                className="absolute top-4 right-4 h-9 w-9 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-4 left-6 right-6 flex items-end gap-4">
                {selected.poster && (
                  <img
                    src={selected.poster}
                    alt={selected.title}
                    className="w-24 sm:w-28 rounded-xl shadow-xl border border-white/15 hidden sm:block"
                  />
                )}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded bg-white/10 text-zinc-200">{selected.year}</span>
                    <span className="text-xs font-bold text-rose-400">RT {selected.rtScore}% Rotten Tomatoes</span>
                    <span className="text-xs font-bold text-amber-400">★ {selected.imdbRating} IMDb</span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white">{selected.title}</h3>
                  {selected.originalTitle !== selected.title && (
                    <p className="text-xs text-zinc-400">Título original: {selected.originalTitle}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
              <p className="text-sm text-zinc-300 leading-relaxed">{selected.overview}</p>

              <div className="p-4 rounded-2xl bg-zinc-950/70 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Dónde ver en México</h4>
                  <a
                    href={selected.rtSearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-rose-400 hover:underline flex items-center gap-1"
                  >
                    Ver en Rotten Tomatoes <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-zinc-900 border border-white/5">
                    <span className="text-emerald-400 font-semibold block mb-1">Gratis / Anuncios</span>
                    <span className="text-zinc-300">
                      {selected.providers.free.length ? selected.providers.free.join(', ') : 'No disponible'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-900 border border-white/5">
                    <span className="text-sky-400 font-semibold block mb-1">Con Suscripción</span>
                    <span className="text-zinc-300">
                      {selected.providers.flatrate.length ? selected.providers.flatrate.join(', ') : 'No disponible'}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-zinc-900 border border-white/5">
                    <span className="text-amber-400 font-semibold block mb-1">Renta / Compra</span>
                    <span className="text-zinc-300">
                      {selected.providers.rent.length ? selected.providers.rent.join(', ') : 'No disponible'}
                    </span>
                  </div>
                </div>

                {(() => {
                  const actions = buildAffiliateActions(selected.title, selected.originalTitle, selected.providers);
                  if (!actions.length) return null;
                  return (
                    <div className="pt-2 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {actions.map((act) => (
                          <a
                            key={act.platform}
                            href={act.url}
                            target="_blank"
                            rel="nofollow sponsored noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 px-3.5 py-2 text-xs font-semibold transition"
                          >
                            <span>{act.label}</span>
                            <span className="rounded bg-zinc-950/10 px-1.5 py-0.5 text-[10px]">{act.badge}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ))}
                      </div>
                      <p className="text-[11px] text-zinc-500">
                        Aviso: Como Afiliado de Amazon y socios participantes, CineStream puede recibir una comisión por suscripciones o rentas calificadas sin costo extra para ti.
                      </p>
                    </div>
                  );
                })()}
              </div>

              <div className="p-4 rounded-2xl bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-indigo-300 flex items-center gap-1.5">
                    <MessageSquareQuote className="w-4 h-4" /> Por qué verla (Comunidad)
                  </span>
                  {social && (
                    <a
                      href={social.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] text-indigo-300 hover:underline"
                    >
                      {social.source} · ▲ {social.upvotes}
                    </a>
                  )}
                </div>

                {loadingSocial ? (
                  <div className="space-y-2 animate-pulse">
                    <div className="h-3 bg-zinc-800 rounded w-1/3" />
                    <div className="h-12 bg-zinc-800 rounded w-full" />
                  </div>
                ) : (
                  <div className="space-y-3">
                    {socialHighlights.length > 0 ? (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {socialHighlights.map((itemRev: any, idx: number) => (
                          <a
                            key={`${itemRev.source}-${idx}`}
                            href={itemRev.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block p-3 rounded-lg bg-zinc-900/90 border border-zinc-800 hover:border-rose-500/50 transition group"
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                              <span className="font-semibold text-rose-400">{itemRev.source}</span>
                              <span className="text-zinc-500 truncate">{itemRev.author} · ▲ {itemRev.upvotes}</span>
                            </div>
                            <p className="text-xs text-zinc-200 leading-relaxed line-clamp-3 group-hover:text-white">
                              "{itemRev.quote}"
                            </p>
                          </a>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-zinc-400">
                        Sin hilos destacados recientes en las APIs abiertas; explora la conversación directa:
                      </p>
                    )}

                    <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-zinc-500">Buscar en:</span>
                      <a
                        href={`https://letterboxd.com/search/${encodeURIComponent(selected.originalTitle || selected.title)}/`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-emerald-950/60 text-emerald-300 border border-zinc-700/80 transition"
                      >
                        Letterboxd ↗
                      </a>
                      <a
                        href={`https://x.com/search?q=${encodeURIComponent(`${selected.originalTitle || selected.title} ${selected.year} movie OR serie`)}&f=top`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-sky-950/60 text-sky-300 border border-zinc-700/80 transition"
                      >
                        X (Twitter) ↗
                      </a>
                      <a
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(`${selected.title} ${selected.year} reseña opinion`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] px-2.5 py-1 rounded-md bg-zinc-800 hover:bg-rose-950/60 text-rose-300 border border-zinc-700/80 transition"
                      >
                        YouTube ↗
                      </a>
                    </div>
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-zinc-950/70 border border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <Subtitles className="w-4 h-4 text-rose-500" /> Subtítulos en Español (Subdivx)
                  </h4>
                  <a
                    href={subSearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-rose-400 hover:underline flex items-center gap-1"
                  >
                    Abrir búsqueda en Subdivx <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                {loadingSubs ? (
                  <p className="text-xs text-zinc-400">Consultando Subdivx...</p>
                ) : subs.length > 0 ? (
                  <div className="space-y-2">
                    {subs.map((s) => (
                      <a
                        key={s.id}
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className="block p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-white/5 transition"
                      >
                        <div className="flex items-center justify-between text-xs font-medium text-white">
                          <span>{s.title}</span>
                          <span className="text-emerald-400 text-[11px]">↓ {s.downloads} descargas</span>
                        </div>
                        <p className="text-[11px] text-zinc-400 line-clamp-2 mt-1">{s.description}</p>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    Haz clic en «Abrir búsqueda en Subdivx» para ver los archivos `.srt` disponibles para{' '}
                    <strong className="text-zinc-200">{selected.originalTitle}</strong>.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <LegalModal docKey={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}