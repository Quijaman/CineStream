function formatBottomAwards(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s || s === 'N/A') return '';
  return s
    .replace(/\bWon (\d+) Oscars?\./gi, (_, n) => (Number(n) === 1 ? '1 Óscar ganado.' : `${n} Óscares ganados.`))
    .replace(/\bNominated for (\d+) Oscars?\./gi, (_, n) => (Number(n) === 1 ? '1 nominación al Óscar.' : `${n} nominaciones al Óscar.`))
    .replace(/\bGanó 1 Óscar\./gi, '1 Óscar ganado.')
    .replace(/\bGanó (\d+) premios Óscar\./gi, (_, n) => `${n} Óscares ganados.`)
    .replace(/\bNominada a 1 Óscar\./gi, '1 nominación al Óscar.')
    .replace(/\bNominada a (\d+) premios Óscar\./gi, (_, n) => `${n} nominaciones al Óscar.`)
    .replace(/\bAnother (\d+) wins? & (\d+) nominations?(?: total)?/gi, (_, w, nom) => `${w} ${Number(w) === 1 ? 'premio' : 'premios'} y ${nom} ${Number(nom) === 1 ? 'nominación' : 'nominaciones'}`)
    .replace(/\b(\d+) wins? & (\d+) nominations?(?: total)?/gi, (_, w, nom) => `${w} ${Number(w) === 1 ? 'premio' : 'premios'} y ${nom} ${Number(nom) === 1 ? 'nominación' : 'nominaciones'}`)
    .replace(/\bWon\b/gi, 'Ganó')
    .replace(/\bNominated for\b/gi, 'Nominada a');
}

import { supabase, isSupabaseConfigured } from './lib/supabase';
import { SupportButtons } from './components/SupportButtons';
const AuthModal = lazy(() => import('./components/AuthModal').then((m) => ({ default: m.AuthModal })));
import { getCinemaAvatar } from './utils/cinemaAvatar';
const UserPanelModal = lazy(() => import('./components/UserPanelModal').then((m) => ({ default: m.UserPanelModal })));
const AdminPanel = lazy(() => import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel })));
const EditorialPage = lazy(() => import('./pages/EditorialPage'));
const EditorialEditor = lazy(() => import('./pages/EditorialEditor'));
import type { User } from '@supabase/supabase-js';
import React, { useState, useEffect, useCallback, useMemo, useRef, lazy, Suspense } from 'react';
import {
  Film, Tv, Flame, Trophy, Sparkles, Search, Subtitles, ExternalLink,
  Award, Star, Calendar, MessageSquareQuote, CheckCircle2, DollarSign,
  Gift, X, Loader2, ChevronRight, Play, SlidersHorizontal, Sun, Moon,
  TrendingUp, Shuffle, Bookmark, Eye, EyeOff, Copy, Check, Dices, Youtube,
  Skull, Globe, Clock, Clapperboard, ShieldAlert, ChevronDown, ChevronUp,
} from 'lucide-react';
import { MediaItem, SubdivxItem, SocialHighlight } from './types';
import { AdBanner } from './components/AdBanner';
import { trackPageView, trackEvent } from './utils/analytics';
import { LegalModal, LegalDocKey } from './components/LegalModal';
import { buildAffiliateActions, trackAffiliateClick, resolveAffiliateActions } from './utils/affiliateLinks';
import { HeroMixedCarousel, type HeroMovieSlide } from './components/HeroMixedCarousel';

const WATCHED_TYPES_KEY = 'cinestream_watched_types_v1';

function renderHalfStars(rating: number, isLight: boolean, sizeClass = 'h-3.5 w-3.5') {
  const val = Math.max(0, Math.min(5, Number(rating) || 0));
  return (
    <span className="inline-flex items-center gap-0.5 align-middle">
      {[1, 2, 3, 4, 5].map((starVal) => {
        const isFull = val >= starVal;
        const isHalf = !isFull && val >= starVal - 0.5;
        const clipId = `cs-rev-${starVal}-${Math.round(val * 10)}`;
        return (
          <svg key={starVal} viewBox="0 0 24 24" className={sizeClass} aria-hidden="true">
            <defs>
              <clipPath id={clipId}><rect x="0" y="0" width="12" height="24" /></clipPath>
            </defs>
            <path d="M12 2.2l2.95 6.08 6.7.95-4.87 4.7 1.17 6.67L12 17.44l-5.95 3.16 1.17-6.67-4.87-4.7 6.7-.95L12 2.2z" className={isLight ? 'fill-stone-300' : 'fill-zinc-700'} />
            {isFull && <path d="M12 2.2l2.95 6.08 6.7.95-4.87 4.7 1.17 6.67L12 17.44l-5.95 3.16 1.17-6.67-4.87-4.7 6.7-.95L12 2.2z" className="fill-amber-400" />}
            {isHalf && <path d="M12 2.2l2.95 6.08 6.7.95-4.87 4.7 1.17 6.67L12 17.44l-5.95 3.16 1.17-6.67-4.87-4.7 6.7-.95L12 2.2z" clipPath={`url(#${clipId})`} className="fill-amber-400" />}
          </svg>
        );
      })}
    </span>
  );
}
const RT_OVERRIDES_KEY = 'cinestream_rt_overrides_v1';
const RT_OVERRIDE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function readRtOverrides(): Record<string, { rtScore: number; imdbRating?: string | null; ts: number }> {
  try {
    const raw = localStorage.getItem(RT_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const now = Date.now();
    const clean: Record<string, { rtScore: number; imdbRating?: string | null; ts: number }> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      const item = v as any;
      if (item && typeof item.rtScore === 'number' && item.rtScore > 0 && now - Number(item.ts || 0) < RT_OVERRIDE_TTL_MS) {
        clean[k] = { rtScore: item.rtScore, imdbRating: item.imdbRating ?? null, ts: Number(item.ts) };
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveRtOverride(id: number | string, mediaType: string, rtScore: number, imdbRating?: string | null) {
  if (!Number.isFinite(Number(rtScore)) || Number(rtScore) <= 0) return;
  try {
    const map = readRtOverrides();
    const key = `${mediaType || 'movie'}_${id}`;
    map[key] = { rtScore: Number(rtScore), imdbRating: imdbRating ?? null, ts: Date.now() };
    localStorage.setItem(RT_OVERRIDES_KEY, JSON.stringify(map));
  } catch {}
}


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
  { id: '10749', label: 'Romance' },
];

const MOVIE_GENRE_IDS = new Set(MOVIE_GENRES.map((g) => g.id).filter(Boolean));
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
  { id: '10749', label: 'Romance' },
];

const PLATFORM_ALIASES: Record<string, string[]> = {
  netflix: ['netflix'],
  amazon: ['prime video', 'amazon prime', 'amazon'],
  max: ['max', 'hbo max'],
  disney: ['disney+', 'disney plus', 'disney'],
  apple: ['apple tv+', 'apple tv', 'apple'],
  'mercado play': ['mercado play'],
  mubi: ['mubi'],
  vix: ['vix', 'vix+'],
  claro: ['claro video', 'claro'],
  pluto: ['pluto tv', 'pluto'],
  paramount: ['paramount+', 'paramount plus', 'paramount'],
  universal: ['universal+', 'universal plus', 'universal'],
};

const STREAMING_PLATFORMS = [
  { id: '', label: 'Todas' },
  { id: 'netflix', label: 'Netflix' },
  { id: 'amazon', label: 'Prime Video' },
  { id: 'max', label: 'Max' },
  { id: 'disney', label: 'Disney+' },
  { id: 'apple', label: 'Apple TV+' },
  { id: 'mercado play', label: 'Mercado Play' },
  { id: 'tubi', label: 'Tubi' },
  { id: 'mubi', label: 'Mubi' },
  { id: 'vix', label: 'ViX' },
  { id: 'claro', label: 'Claro Video' },
  { id: 'pluto', label: 'Pluto TV' },
  { id: 'paramount', label: 'Paramount+' },
  { id: 'universal', label: 'Universal+' },
  { id: 'youtube', label: 'YouTube' },
];

const INTERNATIONAL_LANGS = [
  { id: '', label: 'Todo el mundo (No inglés)' },
  { id: 'ko', label: 'Corea del Sur (Coreano)' },
  { id: 'ja', label: 'Japón (Japonés)' },
  { id: 'es', label: 'Cine en Español (MX / LATAM / ES)' },
  { id: 'fr', label: 'Francia (Francés)' },
  { id: 'de', label: 'Alemania (Alemán)' },
  { id: 'it', label: 'Italia (Italiano)' },
  { id: 'sv', label: 'Cine Nórdico (Sueco)' },
  { id: 'hi', label: 'India (Hindi)' },
];

const MOOD_PRESETS = [
  {
    id: 'tension',
    emoji: '😰',
    label: 'Tensión al borde',
    description: 'Suspenso, misterio y thrillers que atrapan',
    movieGenre: '53',
    tvGenre: '9648',
    minRt: false,
  },
  {
    id: 'laugh',
    emoji: '✨',
    label: '😌Para reír y relajarse',
    description: 'Comedias ligeras para desconectar',
    movieGenre: '35',
    tvGenre: '35',
    minRt: false,
  },
  {
    id: 'mindbend',
    emoji: '🤯',
    label: 'Volar la cabeza',
    description: 'Ciencia ficción, giros y tramas complejas',
    movieGenre: '878',
    tvGenre: '10765',
    minRt: true,
  },
  {
    id: 'adrenaline',
    emoji: '⚡',
    label: 'Adrenalina pura',
    description: 'Acción intensa y ritmo sin descanso',
    movieGenre: '28',
    tvGenre: '10759',
    minRt: false,
  },
  {
    id: 'cozy_drama',
    emoji: '✨',
    label: '🎬Buena historia',
    description: 'Drama bien escrito y aclamado por la crítica',
    movieGenre: '18',
    tvGenre: '18',
    minRt: true,
  },
  {
    id: 'spooky',
    emoji: '✨',
    label: '🌛Noche de miedo',
    description: 'Terror y atmósfera oscura',
    movieGenre: '27',
    tvGenre: '9648',
    minRt: false,
  },
  {
    id: 'romance',
    emoji: '✨',
    label: 'Romance',
    description: 'Historias de amor, química y emociones intensas',
    movieGenre: '10749',
    tvGenre: '10749',
    minRt: false,
  },
];

function getThemeByHour(): 'light' | 'dark' {
  const hour = new Date().getHours();
  return hour >= 7 && hour < 19 ? 'light' : 'dark';
}

function readStoredList(key: string): MediaItem[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getTvStatusBadge(item: any): string | null {
  if (item?.badgeLabel) return String(item.badgeLabel);
  if (item?.mediaType !== 'tv') return null;
  const now = Date.now();
  const daysSince = (val?: string) => {
    if (!val) return Infinity;
    const t = Date.parse(val);
    return Number.isNaN(t) ? Infinity : (now - t) / 86400000;
  };
  const firstAge = daysSince(item?.firstAirDate || item?.first_air_date || item?.releaseDate);
  const lastAge = daysSince(item?.lastAirDate || item?.last_air_date);
  const seasons = Number(item?.numberOfSeasons || item?.number_of_seasons || 0);
  if (firstAge <= 90 && (seasons <= 1 || !item?.lastAirDate)) return 'Serie nueva';
  if (lastAge <= 90 && firstAge > 90) return 'Temporada nueva';
  return null;
}


function syncKnownTvId(id: number, mediaType?: string) {
  if (mediaType !== 'tv' || !Number.isFinite(id)) return;
  try {
    const key = 'cinestream_known_tv_ids_v1';
    const raw = localStorage.getItem(key);
    const arr = raw ? JSON.parse(raw) : [];
    const set = new Set(Array.isArray(arr) ? arr.map(Number).filter(Number.isFinite) : []);
    set.add(Number(id));
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch {}
}

function saveWatchedMediaType(id: number, mediaType?: string) {
  try {
    if (mediaType !== 'movie' && mediaType !== 'tv') return;
    const raw = localStorage.getItem(WATCHED_TYPES_KEY);
    const map = raw ? JSON.parse(raw) : {};
    map[Number(id)] = mediaType;
    localStorage.setItem(WATCHED_TYPES_KEY, JSON.stringify(map));
    syncKnownTvId(id, mediaType);
  } catch {}
}

function App() {
  const [routePath, setRoutePath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const onPopState = () => setRoutePath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateEditorial = useCallback((path: string) => {
    if (typeof window === 'undefined') return;
    window.history.pushState({}, '', path);
    setRoutePath(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const editorialMatch = routePath.match(/^\/editorial\/([^/]+)\/?$/);
  const isEditorialIndex = routePath === '/editorial' || routePath === '/editorial/';
  const activeEditorialSlug = editorialMatch ? decodeURIComponent(editorialMatch[1]) : undefined;
  const isEditorRoute = routePath === '/admin/editor';
  const isEditorialView = isEditorialIndex || Boolean(activeEditorialSlug) || isEditorRoute;
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [tab, setTab] = useState<'newest' | 'popular' | 'weekly' | 'top_rated' | 'discover'>('newest');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [genre, setGenre] = useState('');
  const [yearFrom, setYearFrom] = useState('');
  const [yearTo, setYearTo] = useState('');
  const [access, setAccess] = useState('');
  const [platformFilter, setPlatformFilter] = useState('');
  const [certifiedOnly, setCertifiedOnly] = useState(false);
  const [bestRtOnly, setBestRtOnly] = useState(false);
  const [ratingSource, setRatingSource] = useState<'all' | 'rt' | 'imdb' | 'cinestream'>('all');
  const [ratingMin, setRatingMin] = useState<string>('');
  const [awardsOnly, setAwardsOnly] = useState(false);
  const [internationalOnly, setInternationalOnly] = useState(false);
  const [originLang, setOriginLang] = useState('');
  const [selectedMood, setSelectedMood] = useState('');
  const [collectionView, setCollectionView] = useState<'all' | 'watchlist' | 'hyped'>('all');
  const [hypedItems, setHypedItems] = useState<Record<string, { item: MediaItem; score: number; updatedAt: number }>>(() => {
    try {
      const raw = localStorage.getItem('cinestream_hyped');
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [heroSeed, setHeroSeed] = useState<number>(() => Math.floor(Math.random() * 1000));

  const [watchlist, setWatchlist] = useState<MediaItem[]>(() => readStoredList('cinestream_watchlist'));
  const [watchedIds, setWatchedIds] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem('cinestream_watched');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
    } catch {
      return [];
    }
  });

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [userPanelOpen, setUserPanelOpen] = useState(false);
  const [adminPanelOpen, setAdminPanelOpen] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [myHypeIds, setMyHypeIds] = useState<number[]>([]);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [roleChecked, setRoleChecked] = useState<boolean>(false);
  const [reviews, setReviews] = useState<any[]>([]);
  const [communityRatings, setCommunityRatings] = useState<Record<string, { avg: number; count: number }>>({});
  const [reviewsLoading, setReviewsLoading] = useState<boolean>(false);
  const [newReviewText, setNewReviewText] = useState<string>('');
  const [newReviewRating, setNewReviewRating] = useState<number>(5);
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  // --- HYPE GLOBAL SINCRONIZADO EN SUPABASE ---
  
  useEffect(() => {
    if (!supabase || !authUser) {
      setMyHypeIds([]);
      return;
    }
    supabase
      .from('hype_votes')
      .select('media_id')
      .eq('user_id', authUser.id)
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setMyHypeIds((data || []).filter(Boolean).map((r: any) => Number(r.media_id)).filter(Number.isFinite));
        }
      });
  }, [authUser]);

  
  useEffect(() => {
    if (!supabase || !authUser) {
      setIsAdmin(false);
      setRoleChecked(true);
      return;
    }
    setRoleChecked(false);
    supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', authUser.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          console.error('Error comprobando rol de admin:', error);
          setIsAdmin(false);
          setRoleChecked(true);
          return;
        }
        const ok = data?.role === 'admin';
        setIsAdmin(ok);
        if (!ok) setAdminPanelOpen(false);
        setRoleChecked(true);
      });
  }, [authUser]);

  
  
  const loadCommunityRatings = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('media_id, media_type, rating');
      if (error || !Array.isArray(data)) return;

      const buckets: Record<string, { sum: number; count: number }> = {};
      for (const row of data) {
        const val = Number(row?.rating);
        const mid = Number(row?.media_id);
        if (!Number.isFinite(val) || val <= 0 || !Number.isFinite(mid)) continue;
        const mType = row?.media_type || 'movie';
        const key = `${mType}-${mid}`;
        if (!buckets[key]) buckets[key] = { sum: 0, count: 0 };
        buckets[key].sum += val;
        buckets[key].count += 1;
      }

      const nextMap: Record<string, { avg: number; count: number }> = {};
      for (const [k, b] of Object.entries(buckets)) {
        nextMap[k] = {
          avg: Number((b.sum / b.count).toFixed(1)),
          count: b.count,
        };
      }
      setCommunityRatings(nextMap);
    } catch {}
  }, []);

  useEffect(() => {
    loadCommunityRatings();
  }, [loadCommunityRatings]);

  const getCommunityRating = (item?: MediaItem | null) => {
    if (!item || item.id === undefined) return null;
    const key = `${item.mediaType || 'movie'}-${item.id}`;
    return communityRatings[key] || null;
  };

  const loadReviews = useCallback(async (mediaId?: number | null, mediaType?: string) => {
    if (!supabase || !mediaId) {
      setReviews([]);
      return;
    }
    setReviewsLoading(true);
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .eq('media_id', Number(mediaId))
        .eq('media_type', mediaType || 'movie')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('Error cargando reseñas:', error);
        setReviews([]);
      } else {
        setReviews(Array.isArray(data) ? data : []);
      }
    } finally {
      setReviewsLoading(false);
    }
  }, []);

    const existingUserReview = useMemo(() => {
    if (!authUser?.id || !Array.isArray(reviews)) return null;
    return reviews.find((r) => r?.user_id === authUser.id) || null;
  }, [reviews, authUser?.id]);
const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !authUser) {
      setAuthModalOpen(true);
      return;
    }
    const cleanComment = newReviewText.trim();
    if (!selected?.id) return;

    setSubmittingReview(true);
    try {
      const authorName =
        (authUser.user_metadata?.full_name as string | undefined)?.trim() ||
        authUser.email?.split('@')[0] ||
        'Usuario';
      const authorAvatarId = (authUser.user_metadata?.avatar_id as string | undefined) || null;

      const reviewPayload = {
        user_id: authUser.id,
        media_id: Number(selected.id),
        media_type: selected.mediaType || 'movie',
        author_name: authorName,
        author_avatar_id: authorAvatarId,
        rating: Math.min(5, Math.max(0.5, Math.round(Number(newReviewRating) * 2) / 2)),
        comment: cleanComment || null,
      };
      const { error } = existingUserReview?.id
        ? await supabase
            .from('reviews')
            .update({
              rating: reviewPayload.rating,
              comment: reviewPayload.comment,
              author_name: reviewPayload.author_name,
              author_avatar_id: reviewPayload.author_avatar_id,
            })
            .eq('id', existingUserReview.id)
        : await supabase.from('reviews').insert(reviewPayload);

      if (error) {
        console.error('Error publicando reseña:', error);
      } else {
        setNewReviewText('');
        await loadReviews(Number(selected.id), selected.mediaType || 'movie');
        await loadCommunityRatings();
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDeleteReview = async (reviewId: number) => {
    if (!supabase || !authUser) return;
    const { error } = await supabase.from('reviews').delete().eq('id', reviewId);
    if (error) {
      console.error('Error eliminando reseña:', error);
    } else if (selected?.id) {
      await loadReviews(Number(selected.id), selected.mediaType || 'movie');
        await loadCommunityRatings();
    }
  };

  const adminRemoveHypedItem = async (mediaId: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!supabase || !isAdmin || !Number.isFinite(mediaId)) return;

    await supabase.from('hype_votes').delete().eq('media_id', mediaId);
    await supabase.from('hyped_items').delete().eq('media_id', mediaId);
    await loadGlobalHyped();
  };

  const loadGlobalHyped = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('hyped_items')
        .select('media_id, media_type, hype_score, item_data');
      if (error) {
        console.error('Error cargando hype global desde Supabase:', error);
        return;
      }
      if (Array.isArray(data)) {
        const nextHyped: Record<string, any> = {};
        for (const row of data) {
          const mid = Number(row?.media_id);
          if (!Number.isFinite(mid) || mid <= 0) continue;
          const baseItem = row?.item_data && typeof row.item_data === 'object' ? row.item_data : {};
          const score = Number(row?.hype_score) || 1;
          nextHyped[String(mid)] = {
            ...baseItem,
            id: Number(baseItem?.id) || mid,
            title: baseItem.title || baseItem.name || `Título #${mid}`,
            mediaType: baseItem.mediaType || (row as any)?.media_type || 'movie',
            providers: baseItem.providers || { free: [], flatrate: [], rent: [] },
            hypeScore: score,
            score,
            count: score,
          };
        }
        setHypedItems(nextHyped);
      }
    } catch (err) {
      console.error('Error inesperado cargando hype global:', err);
    }
  }, []);

  useEffect(() => {
    if (!supabase) return;
    loadGlobalHyped();

    const channel = supabase
      .channel('public-hyped-items-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'hyped_items' },
        () => {
          loadGlobalHyped();
        }
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [loadGlobalHyped]);


  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) return;

    supabase.auth.getSession().then(({ data }) => {
      setAuthUser(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      setAuthUser(session?.user ?? null);
      if (event === 'PASSWORD_RECOVERY') {
        setAuthModalOpen(false);
        setUserPanelOpen(true);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const lastSyncedUserRef = useRef<string | null>(null);

  const runCloudSync = useCallback(async () => {
    if (!supabase || !authUser) return;
    const client = supabase;
    try {
      const { data: remoteWatchlist } = await client
        .from('watchlist')
        .select('media_id, item_data')
        .eq('user_id', authUser.id);

      const remoteItems: any[] = (remoteWatchlist || [])
        .map((r: any) => r.item_data)
        .filter((it: any) => it && it?.id !== undefined && it?.id !== null);

      const mergedMap = new Map<string, any>();
      for (const it of remoteItems) {
        mergedMap.set(String(it.id), it);
      }
      for (const it of watchlist) {
        const key = String(it?.id ?? '');
        if (key && !mergedMap.has(key)) {
          mergedMap.set(key, it);
        }
      }
      const mergedList = Array.from(mergedMap.values());
      setWatchlist(mergedList);

      const remoteKeySet = new Set(remoteItems.map((it: any) => String(it.id)));
      const missingInCloud = mergedList.filter((it: any) => !remoteKeySet.has(String(it?.id ?? '')));
      if (missingInCloud.length > 0) {
        const rows = missingInCloud.map((it: any) => ({
          user_id: authUser.id,
          media_id: it?.id,
          media_type: it.mediaType || 'movie',
          item_data: it,
        }));
        await client.from('watchlist').upsert(rows, { onConflict: 'user_id,media_id' });
      }

      const { data: remoteWatched } = await client
        .from('watched_items')
        .select('media_id')
        .eq('user_id', authUser.id);

      const remoteWatchedNums = (remoteWatched || [])
        .map((r: any) => Number(r.media_id))
        .filter(Number.isFinite);

      const localWatchedNums = (watchedIds || [])
        .map((id: any) => Number(id))
        .filter(Number.isFinite);

      const mergedWatched = Array.from(new Set([...remoteWatchedNums, ...localWatchedNums]));
      setWatchedIds(mergedWatched);
      try {
        const raw = localStorage.getItem(WATCHED_TYPES_KEY);
        const map = raw ? JSON.parse(raw) : {};
        for (const it of (watchlist || [])) {
          if (it?.id && (it.mediaType === 'tv' || it.mediaType === 'movie')) map[Number(it.id)] = it.mediaType;
        }
        localStorage.setItem(WATCHED_TYPES_KEY, JSON.stringify(map));
      } catch {}

      const remoteWatchedSet = new Set(remoteWatchedNums);
      const missingWatched = mergedWatched.filter((id) => !remoteWatchedSet.has(id));
      if (missingWatched.length > 0) {
        const wRows = missingWatched.map((media_id) => ({
          user_id: authUser.id,
          media_id,
        }));
        await client.from('watched_items').upsert(wRows, { onConflict: 'user_id,media_id' });
      }

      setLastSyncAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      console.error('Error sincronizando listas con Supabase:', e);
    }
  }, [authUser, watchlist, watchedIds]);

  useEffect(() => {
    if (!authUser?.id || !supabase) {
      lastSyncedUserRef.current = null;
      return;
    }
    if (lastSyncedUserRef.current === authUser.id) return;
    lastSyncedUserRef.current = authUser.id;
    runCloudSync();
  }, [authUser?.id, runCloudSync]);

  
  const [hideWatched, setHideWatched] = useState(false);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const savedMode = localStorage.getItem('cinestream_theme_mode');
      const savedTheme = localStorage.getItem('cinestream_theme_value');
      if (savedMode === 'manual' && (savedTheme === 'light' || savedTheme === 'dark')) {
        return savedTheme;
      }
    } catch {}
    return getThemeByHour();
  });

  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [localVisibleLimit, setLocalVisibleLimit] = useState(16);
  const [loadingRandom, setLoadingRandom] = useState(false);
  const [error, setError] = useState('');

  const [selected, setSelected] = useState<MediaItem | null>(null);

  useEffect(() => {
    if (selected && (selected as any).id !== undefined) {
      const s: any = selected;
      const mType = s.mediaType === 'tv' ? 'tv' : 'movie';
      const label = String(s.title || s.name || s.originalTitle || s.id);
      trackPageView(`/ficha/${mType}-${s.id}`, `${label} · CineStream`);
      trackEvent('open_title_modal', { media_type: mType, media_id: String(s.id), title: label });
    } else if (collectionView && collectionView !== 'all') {
      trackPageView(`/${collectionView}`, document.title);
    } else {
      trackPageView('/', document.title);
    }
  }, [selected?.id, collectionView]);

  useEffect(() => {
    if (!selected?.id) return;
    if (existingUserReview) {
      setNewReviewRating(Number(existingUserReview.rating) || 5);
      setNewReviewText(existingUserReview.comment || '');
    }
  }, [selected?.id, existingUserReview]);
  const [resolvedAffiliateActions, setResolvedAffiliateActions] = useState<Array<{ platform: string; label: string; url: string; badge: string }>>([]);

  useEffect(() => {
    let active = true;
    if (!selected) {
      setResolvedAffiliateActions([]);
      return;
    }
    setResolvedAffiliateActions([]);
    resolveAffiliateActions({
      title: selected.title,
      originalTitle: selected.originalTitle,
      mediaType: selected.mediaType,
      year: selected.year,
      providers: (selected as any).providers,
    }).then((list) => {
      if (active) setResolvedAffiliateActions(list);
    });
    return () => {
      active = false;
    };
  }, [selected]);

  useEffect(() => {
    if (selected?.id) {
      loadReviews(Number(selected.id), selected.mediaType || 'movie');
      setNewReviewText('');
      setNewReviewRating(5);
    } else {
      setReviews([]);
    }
  }, [selected?.id, selected?.mediaType, loadReviews]);

  React.useEffect(() => {
    try {
      const k = 'cinestream_visit_sent_' + (window.location.pathname || '/');
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, '1');
      const excluded = localStorage.getItem('cinestream_ignore_visits') === '1';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      const send = async () => {
        if (supabase) {
          const { data: s } = await supabase.auth.getSession();
          if (s?.session?.access_token) headers.Authorization = 'Bearer ' + s.session.access_token;
        }
        await fetch('/api/visits', {
          method: 'POST',
          headers,
          body: JSON.stringify({ path: window.location.pathname || '/', excluded }),
        });
      };
      send().catch(() => {});
    } catch {}
  }, []);

  const hydratedDetailKeyRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!selected?.id) { hydratedDetailKeyRef.current = ''; return; }
    const mediaType = selected.mediaType === 'tv' ? 'tv' : 'movie';
    const key = `${mediaType}:${selected.id}`;
    const hasProviders =
      (selected.providers?.free?.length || 0) +
        (selected.providers?.flatrate?.length || 0) +
        (selected.providers?.rent?.length || 0) >
      0;

    if (hydratedDetailKeyRef.current === key && hasProviders) return;
    hydratedDetailKeyRef.current = key;

    let cancelled = false;
    fetch(`/api/details?id=${selected.id}&mediaType=${mediaType}&region=${region}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled || !d) return;
        setExtraDetails((prev: any) => ({
          ...(prev || {}),
          runtime: d.runtime ?? prev?.runtime ?? null,
          certification: d.certification ?? prev?.certification ?? null,
          director: d.director ?? prev?.director ?? null,
          cast: Array.isArray(d.cast) && d.cast.length ? d.cast : (prev?.cast || []),
          genres: Array.isArray(d.genres) && d.genres.length ? d.genres : (prev?.genres || []),
          awards: d.awards ?? prev?.awards ?? null,
          rtScore: typeof d.rtScore === 'number' ? d.rtScore : (prev?.rtScore ?? null),
          imdbRating: d.imdbRating ?? prev?.imdbRating ?? null,
          trivia: Array.isArray(d.trivia) && d.trivia.length ? d.trivia : (prev?.trivia || []),
          trailerUrl: d.trailerUrl ?? prev?.trailerUrl ?? null,
          youtubeFree: d.youtubeFree ?? prev?.youtubeFree ?? null,
          series_status: d.series_status ?? prev?.series_status ?? null,
          tv_type: d.tv_type ?? d.type ?? prev?.tv_type ?? null,
          in_production: typeof d.in_production === 'boolean' ? d.in_production : (prev?.in_production ?? null),
          number_of_seasons: d.number_of_seasons ?? prev?.number_of_seasons ?? null,
          current_season: d.current_season ?? prev?.current_season ?? null,
        }));

        setSelected((prev: any) => {
          if (!prev || prev.id !== selected.id) return prev;
          const apiProviders = {
            free: Array.isArray(d.providers?.free) ? d.providers.free : [],
            flatrate: Array.isArray(d.providers?.flatrate) ? d.providers.flatrate : [],
            rent: Array.isArray(d.providers?.rent) ? d.providers.rent : [],
          };
          const hasApiProviders =
            apiProviders.free.length + apiProviders.flatrate.length + apiProviders.rent.length > 0;
          return {
            ...prev,
            title: prev.title || d.title || d.name || '',
            originalTitle: prev.originalTitle || d.original_title || d.original_name || prev.title || '',
            overview: prev.overview || d.overview || '',
            poster:
              prev.poster ||
              (d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : prev.poster),
            providers: hasApiProviders ? apiProviders : (prev.providers || apiProviders),
            rtScore: typeof d.rtScore === 'number' && d.rtScore > 0 ? d.rtScore : prev.rtScore,
            imdbRating: d.imdbRating || (prev as any)?.imdbRating || null,
          };
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [selected?.id, selected?.mediaType]);
  const [socialHighlights, setSocialHighlights] = useState<any[]>([]);
  const [subs, setSubs] = useState<SubdivxItem[]>([]);
  const [subFilter, setSubFilter] = useState<'ALL' | '1080P' | 'WEB-DL' | 'BLURAY'>('ALL');
  const [subSearchUrl, setSubSearchUrl] = useState('');
  const [loadingSubs, setLoadingSubs] = useState(false);
  const [social, setSocial] = useState<SocialHighlight | null>(null);
  const [loadingSocial, setLoadingSocial] = useState(false);
  const [extraDetails, setExtraDetails] = useState<{
    runtime: string | null;
    certification: string | null;
    director: string | null;
    cast: string[];
    genres?: string[];
    awards?: string | null;
    rtScore?: number | null;
    imdbRating?: string | null;
    trivia?: string[];
    youtubeFree?: {
      videoId: string;
      title: string;
      channelTitle: string;
      url: string;
      source: 'youtube_api' | 'tmdb_provider';
    } | null;
    trailerUrl?: string | null;
  } | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [copiedTitle, setCopiedTitle] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);


  const handleShareMedia = async (item: any) => {
    if (!item || item.id === undefined) return;
    trackEvent('share_title', { media_type: item.mediaType === 'tv' ? 'tv' : 'movie', media_id: String(item.id), title: String(item.title || (item as any).name || '') });
    const mediaType = item.mediaType === 'tv' ? 'tv' : 'movie';
    const shareUrl = `${window.location.origin}/ficha/${mediaType}-${item.id}?utm_source=share&utm_medium=social`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: item.title || item.name || 'CineStream',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Si el usuario cancela el sheet nativo, caemos al portapapeles
    }
    try {
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedShareLink(true);
      setTimeout(() => setCopiedShareLink(false), 2200);
    } catch {
      window.prompt('Copia este enlace:', shareUrl);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('media') || '').trim();
    const match = raw.match(/^(movie|tv)[-_](\d+)$/i);
    if (!match) return;
    const mediaType = match[1].toLowerCase();
    const id = Number(match[2]);
    if (!Number.isFinite(id)) return;
    fetch(`/api/details?id=${id}&mediaType=${mediaType}&region=${region}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
                const releaseDate = String(d.release_date || d.first_air_date || '');
        const item = {
          id,
          mediaType: mediaType as 'movie' | 'tv',
          title: d.title || d.name || d.original_title || d.original_name || `Título #${id}`,
          originalTitle: d.original_title || d.original_name || d.title || d.name || '',
          overview: d.overview || '',
          year: releaseDate.slice(0, 4),
          releaseDate,
          imdbId: d.imdb_id || d.imdbId || '',
          rtScore: typeof d.rtScore === 'number' ? d.rtScore : 0,
          isRealRt: Boolean(d.isRealRt),
          poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null,
          backdrop: d.backdrop_path ? `https://image.tmdb.org/t/p/w780${d.backdrop_path}` : null,
          providers: d.providers || { free: [], flatrate: [], rent: [] },
        } as unknown as MediaItem;
        if (typeof openDetails === 'function') {
          openDetails(item);
        }
      })
      .catch(() => {});
  }, []);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [region, setRegion] = useState<'MX' | 'US' | 'ES'>(() => {
    try {
      const saved = localStorage.getItem('cinestream_region');
      return saved === 'US' || saved === 'ES' ? saved : 'MX';
    } catch {
      return 'MX';
    }
  });
  useEffect(() => {
    try { localStorage.setItem('cinestream_region', region); } catch {}
  }, [region]);
  const isLight = theme === 'light';
  useEffect(() => {
    document.documentElement.classList.toggle('dark', !isLight);
  }, [isLight]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (genre) count++;
    if (access) count++;
    if (yearFrom) count++;
    if (yearTo) count++;
    if (certifiedOnly) count++;
    if (bestRtOnly) count++;
    if (hideWatched) count++;
    return count;
  }, [genre, access, yearFrom, yearTo, certifiedOnly, bestRtOnly, hideWatched]);

  useEffect(() => {
    try {
      localStorage.setItem('cinestream_watchlist', JSON.stringify(watchlist));
    } catch {}
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem('cinestream_hyped', JSON.stringify(hypedItems));
    } catch {}
  }, [hypedItems]);

  const getHypeKey = (item: MediaItem) => `${item.mediaType}-${item.id}`;

  const getHypeScore = (item?: MediaItem | null) => {
    if (!item || item.id === undefined) return 0;
    const byId = hypedItems?.[String(item.id)];
    const byKey = hypedItems?.[getHypeKey(item)];
    const entry = byId ?? byKey;
    if (typeof entry === 'number') return entry;
    return Number((entry as any)?.hypeScore ?? (entry as any)?.score ?? (entry as any)?.count ?? 0) || 0;
  };

  const isHyped = (item: MediaItem) => getHypeScore(item) > 0;

  const handleHype = async (item: any, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const targetItem = typeof item === 'object' && item !== null ? item : null;
    const mediaId = Number(targetItem ? targetItem.id : item);
    if (!Number.isFinite(mediaId)) return;

    if (!supabase || !authUser) {
      setAuthModalOpen(true);
      return;
    }

    const alreadyVoted = myHypeIds.includes(mediaId);
    const existingEntry = hypedItems?.[String(mediaId)];
    const currentScore = typeof existingEntry === 'number'
      ? existingEntry
      : Number((existingEntry as any)?.hypeScore ?? (existingEntry as any)?.score ?? (existingEntry as any)?.count ?? 0) || 0;

    if (alreadyVoted) {
      setMyHypeIds((prev) => prev.filter((id) => id !== mediaId));
      const nextScore = Math.max(0, currentScore - 1);
      setHypedItems((prev: any) => {
        const next = { ...prev };
        if (nextScore === 0) {
          delete next[String(mediaId)];
        } else {
          next[String(mediaId)] = {
            ...(typeof next[String(mediaId)] === 'object' && next[String(mediaId)] !== null ? next[String(mediaId)] : {}),
            ...(targetItem || {}),
            id: mediaId,
            hypeScore: nextScore,
            score: nextScore,
            count: nextScore,
          };
        }
        return next;
      });

      const { error } = await supabase
        .from('hype_votes')
        .delete()
        .eq('user_id', authUser.id)
        .eq('media_id', mediaId);

      if (error) console.error('Error quitando voto de hype:', error);
    } else {
      setMyHypeIds((prev) => [...prev, mediaId]);
      const nextScore = currentScore + 1;
      setHypedItems((prev: any) => ({
        ...prev,
        [String(mediaId)]: {
          ...(typeof prev?.[String(mediaId)] === 'object' && prev[String(mediaId)] !== null ? prev[String(mediaId)] : {}),
          ...(targetItem || {}),
          id: mediaId,
          hypeScore: nextScore,
          score: nextScore,
          count: nextScore,
        },
      }));

      const { error } = await supabase
        .from('hype_votes')
        .insert({
          user_id: authUser.id,
          media_id: mediaId,
          media_type: targetItem?.mediaType || 'movie',
          item_data: targetItem || { id: mediaId },
        });

      if (error) console.error('Error registrando voto de hype:', error);
    }
  };
  const removeHype = (item: MediaItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const key = getHypeKey(item);
    setHypedItems((prev) => {
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  };

  useEffect(() => {
    try {
      localStorage.setItem('cinestream_watched', JSON.stringify(watchedIds));
    } catch {}
  }, [watchedIds]);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('cinestream_theme_mode', 'manual');
        localStorage.setItem('cinestream_theme_value', next);
      } catch {}
      return next;
    });
  };

  useEffect(() => {
    const interval = setInterval(() => {
      try {
        if (localStorage.getItem('cinestream_theme_mode') === 'manual') return;
      } catch {}
      setTheme(getThemeByHour());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 450);
    return () => clearTimeout(timer);
  }, [query]);

  const toggleWatchlist = (item: MediaItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const existsNow = (watchlist || []).filter(Boolean).some((x) => x && x.id === item.id && x.mediaType === item.mediaType);
    trackEvent('watchlist_toggle', { action: existsNow ? 'remove' : 'add', media_type: item.mediaType || mediaType, media_id: String(item.id), title: String(item.title || (item as any).name || '') });
    setWatchlist((prev) => {
      const exists = (prev || []).filter(Boolean).some((x) => x && x?.id === item.id && x.mediaType === item.mediaType);
      const next = exists
        ? prev.filter((x) => !(x?.id === item.id && x.mediaType === item.mediaType))
        : [...prev, item];

      if (supabase && authUser) {
        if (exists) {
          supabase
            .from('watchlist')
            .delete()
            .eq('user_id', authUser.id)
            .eq('media_id', item.id)
            .then(({ error }) => {
              if (error) console.error('Error eliminando de watchlist en Supabase:', error);
            });
        } else {
          supabase
            .from('watchlist')
            .upsert(
              {
                user_id: authUser.id,
                media_id: item.id,
                media_type: item.mediaType || 'movie',
                item_data: item,
              },
              { onConflict: 'user_id,media_id' }
            )
            .then(({ error }) => {
              if (error) console.error('Error guardando en watchlist en Supabase:', error);
            });
        }
      }

      return next;
    });
  };

  const toggleWatched = (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setWatchedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];

      if (supabase && authUser) {
        if (exists) {
          supabase
            .from('watched_items')
            .delete()
            .eq('user_id', authUser.id)
            .eq('media_id', id)
            .then(({ error }) => {
              if (error) console.error('Error eliminando de watched_items en Supabase:', error);
            });
        } else {
          supabase
            .from('watched_items')
            .upsert(
              {
                user_id: authUser.id,
                media_id: id,
                // Nota: si agregas columna media_type en Supabase, descomenta la siguiente línea
                // media_type: resolvedType,
              },
              { onConflict: 'user_id,media_id' }
            )
            .then(({ error }) => {
              if (error) console.error('Error guardando en watched_items en Supabase:', error);
            });
        }
      }

      return next;
    });
  };

  const isInWatchlist = (item?: MediaItem | null) =>
    Boolean(item && item.id !== undefined) &&
    (watchlist || []).filter(Boolean).some((x) => x && x?.id === item?.id && x?.mediaType === item?.mediaType);

  const isWatched = (id?: number | null) => typeof id === "number" && Number.isFinite(id) && watchedIds.includes(id);

  const fetchCatalog = useCallback(
    async (targetPage: number, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');

      try {
        const effectiveAccess = (tab === 'popular' || tab === 'weekly') && !access ? 'streaming' : access;
        const params = new URLSearchParams({
          mediaType,
          tab,
          query: debouncedQuery,
          genre,
          yearFrom,
          yearTo,
          access: effectiveAccess,
          certifiedOnly: String(certifiedOnly || bestRtOnly),
          international: String(internationalOnly),
          originLang,
          platform: platformFilter,
          page: String(targetPage),
        });

        params.set('region', region);
        const res = await fetch(`/api/catalog?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error cargando datos');

        const __ov = readRtOverrides();
        const __hydrated = (data.results || []).map((it: any) => {
          const hit = __ov[`${it.mediaType || 'movie'}_${it.id}`] || __ov[`movie_${it.id}`] || __ov[`tv_${it.id}`];
          return hit ? { ...it, rtScore: typeof it.rtScore === 'number' && it.rtScore > 0 ? it.rtScore : hit.rtScore, certifiedFresh: it.certifiedFresh || hit.rtScore >= 75 } : it;
        });
        setItems((prev) => {
          if (!append) return __hydrated;
          const seen = new Set(prev.map((it: any) => `${it?.mediaType || 'movie'}-${it?.id}`));
          const fresh = __hydrated.filter((it: any) => !seen.has(`${it?.mediaType || 'movie'}-${it?.id}`));
          return [...prev, ...fresh];
        });
        setPage(append ? Math.max(Number(data.page || 0), targetPage) : (data.page || 1));
        setTotalPages((prevTotal) => {
          const incoming = Number(data.totalPages) || 1;
          if (!append) return incoming;
          return Math.max(prevTotal, incoming, targetPage);
        });
        if (!append) {
          setHeroSeed((s) => s + 1 + Math.floor(Math.random() * 7));
        }
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [mediaType, tab, debouncedQuery, genre, yearFrom, yearTo, access, certifiedOnly, bestRtOnly, internationalOnly, originLang, platformFilter, region]
  );

  useEffect(() => {
    fetchCatalog(1, false);
  }, [fetchCatalog]);

  const displayedItems = useMemo(() => {
    const hypedEntries = Object.values(hypedItems || {}).filter((it: any) => it && typeof it === "object" && it?.id !== undefined).sort((a, b) => b.score - a.score || b.updatedAt - a.updatedAt);
    let list =
      collectionView === 'watchlist'
        ? [...watchlist]
        : collectionView === 'hyped'
          ? hypedEntries
            .map((entry: any) => (entry && entry.item && entry.item.id !== undefined ? entry.item : entry))
            .filter((it: any): it is MediaItem => Boolean(it && it.id !== undefined))
          : [...items];

    if (collectionView === 'all' && (tab === 'popular' || tab === 'weekly')) {
      list = list.filter((it) => it.accessModel !== 'unavailable');
    }

    if (platformFilter) {
      const aliases = PLATFORM_ALIASES[platformFilter.toLowerCase()] || [platformFilter.toLowerCase()];
      list = list.filter((it) => {
        const allProviders = [
          ...(it.providers?.free || []),
          ...(it.providers?.flatrate || []),
          ...(it.providers?.rent || []),
        ].map((prov) => String(prov || '').toLowerCase());
        return allProviders.some((prov) => aliases.some((alias) => prov.includes(alias)));
      });
    }

    if (awardsOnly) {
      list = list.filter(
        (it) => Boolean(it.awards && it.awards.trim().length > 2) || it.certifiedFresh || (it.rtScore || 0) >= 80
      );
    }

    if (hideWatched) {
      list = list.filter((it) => !watchedIds.includes(it?.id));
    }

    if (internationalOnly && collectionView === 'all') {
      const targetLang = originLang.trim().toLowerCase();
      list = list.filter((it: any) => {
        const lang = String(it?.originalLanguage || it?.original_language || '').trim().toLowerCase();
        if (targetLang) return lang === targetLang;
        return lang !== '' && lang !== 'en';
      });
    }

    if (bestRtOnly) {
      list = list
        .filter((it) => (it.rtScore || 0) >= 70 || it.certifiedFresh)
        .sort((a, b) => (b.rtScore || 0) - (a.rtScore || 0));
    }

        if (ratingSource !== 'all' && ratingMin) {
      const minVal = Number(ratingMin);
      if (Number.isFinite(minVal) && minVal > 0) {
        list = list.filter((it: any) => {
          if (ratingSource === 'rt') return Number(it.rtScore || 0) >= minVal;
          if (ratingSource === 'imdb') return Number(String(it.imdbRating || '').replace(',', '.')) >= minVal;
          if (ratingSource === 'cinestream') {
            const mediaType = it.mediaType || 'movie';
            const keys = [`${mediaType}-${it.id}`, `movie-${it.id}`, `tv-${it.id}`, String(it.id)];
            const commEntry = keys.map((k) => communityRatings?.[k]).find((v) => v && Number(v.count || 0) > 0);
            const commAvg = Number(commEntry?.avg || 0);
            const fallbackCs = Number(it.cinestreamScore ?? it.cineStreamScore ?? it.communityScore ?? 0);
            const score = commAvg > 0 ? commAvg : fallbackCs;
            if (score <= 0) return false;
            return Number.isFinite(minVal) && minVal > 0 ? score >= minVal : true;
          }
          return true;
        });
      }
    }

    return list;
  }, [items, watchlist, hypedItems, collectionView, tab, platformFilter, awardsOnly, hideWatched, watchedIds, bestRtOnly, ratingSource, ratingMin, internationalOnly, originLang]);

  const intlAutoPagesRef = React.useRef(0);
  useEffect(() => {
    if (!internationalOnly || collectionView !== 'all') {
      intlAutoPagesRef.current = 0;
      return;
    }
    if (loading || loadingMore) return;
    if (displayedItems.length >= 8 || page >= totalPages || intlAutoPagesRef.current >= 3) return;
    const timer = setTimeout(() => {
      intlAutoPagesRef.current += 1;
      fetchCatalog(page + 1, true);
    }, 150);
    return () => clearTimeout(timer);
  }, [internationalOnly, collectionView, loading, loadingMore, displayedItems.length, page, totalPages, fetchCatalog]);

  const [heroFallbackItem, setHeroFallbackItem] = useState<MediaItem | null>(null);

  const heroItem = useMemo(() => {
    if (debouncedQuery.trim() || collectionView !== 'all') return null;

    const withArt = (arr: any[]) =>
      (arr || []).filter((it) => Boolean(it && it.id !== undefined && (it.backdrop || it.poster)));

    const getYear = (it: any): number => {
      const rawY = it?.year ?? String(it?.releaseDate || it?.release_date || it?.first_air_date || '').slice(0, 4);
      const y = Number(rawY);
      return Number.isFinite(y) && y > 1900 ? y : 0;
    };

    const getRealRt = (it: any): number => {
      if (!it || it.isRealRt === false) return 0;
      const raw = it.rtScore ?? it.rt_score ?? it.rottenTomatoes ?? '';
      const v = Number(String(raw).replace('%', '').trim());
      return Number.isFinite(v) && v > 0 ? v : 0;
    };

    const getImdb = (it: any): number => {
      const v = Number(it?.imdbRating ?? it?.imdb_rating ?? 0);
      return Number.isFinite(v) && v > 0 ? v : 0;
    };

    const rankCandidates = (arr: any[]) =>
      [...arr].sort((a, b) => {
        const aBoth = getRealRt(a) >= 70 && getImdb(a) >= 7 ? 1 : 0;
        const bBoth = getRealRt(b) >= 70 && getImdb(b) >= 7 ? 1 : 0;
        if (bBoth !== aBoth) return bBoth - aBoth;
        const diffRt = getRealRt(b) - getRealRt(a);
        if (diffRt !== 0) return diffRt;
        const diffYear = getYear(b) - getYear(a);
        if (diffYear !== 0) return diffYear;
        return getImdb(b) - getImdb(a);
      });

    const currentYear = new Date().getFullYear();
    const primaryPool = withArt(items).filter((it) => getRealRt(it) >= 70);
    const savedPool = withArt([
      ...(watchlist || []),
      ...Object.values(hypedItems || {}).map((entry: any) => entry?.item || entry),
    ]).filter((it) => getRealRt(it) >= 70);

    const pool = primaryPool.length ? primaryPool : savedPool;
    if (pool.length) {
      const recent2y = pool.filter((it) => getYear(it) >= currentYear - 2);
      const recent4y = pool.filter((it) => getYear(it) >= currentYear - 4);
      const candidates =
        recent2y.length > 0 ? rankCandidates(recent2y) :
        recent4y.length > 0 ? rankCandidates(recent4y) :
        rankCandidates(pool);
      const topSlice = candidates.slice(0, Math.min(6, candidates.length));
      return topSlice[Math.abs(Number(heroSeed || 0)) % topSlice.length] || null;
    }

    if (heroFallbackItem && (heroFallbackItem.backdrop || heroFallbackItem.poster)) {
      return heroFallbackItem;
    }
    return null;
  }, [items, watchlist, hypedItems, communityRatings, debouncedQuery, collectionView, heroSeed, heroFallbackItem]);

  useEffect(() => {
    if (debouncedQuery.trim() || collectionView !== 'all') return;
    const rtOf = (it: any) => {
      if (!it || it.isRealRt === false) return 0;
      const raw = it.rtScore ?? it.rt_score ?? it.rottenTomatoes ?? '';
      const v = Number(String(raw).replace('%', '').trim());
      return Number.isFinite(v) && v > 0 ? v : 0;
    };
    const hasPrimary = (items || []).some((it: any) => rtOf(it) >= 70 && (it?.backdrop || it?.poster));
    if (hasPrimary) {
      setHeroFallbackItem(null);
      return;
    }

    let cancelled = false;
    const params = new URLSearchParams({
      mediaType,
      tab: 'top_rated',
      certifiedOnly: 'true',
      region,
      page: '1',
    });
    fetch(`/api/catalog?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const list = Array.isArray(data)
          ? data
          : (Array.isArray(data.items) ? data.items : (Array.isArray(data.results) ? data.results : []));
        const artList = list.filter((it: any) => it && (it.backdrop || it.poster));
        const ranked = [...artList].sort((a: any, b: any) => rtOf(b) - rtOf(a));
        const pick = ranked.find((it: any) => rtOf(it) >= 70) || ranked.find((it: any) => rtOf(it) >= 65) || null;
        setHeroFallbackItem(pick);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [items, loading, mediaType, region, debouncedQuery, collectionView]);

  const openDetails = async (item: MediaItem) => {
    const catalogMatch = (items || []).find((it: any) => Number(it.id) === Number(item.id) && (it.mediaType || 'movie') === (item.mediaType || 'movie'))
      || (items || []).find((it: any) => Number(it.id) === Number(item.id));
    const mergedItem = catalogMatch
      ? {
          ...catalogMatch,
          ...item,
          providers:
            ((item.providers?.free?.length || 0) + (item.providers?.flatrate?.length || 0) + (item.providers?.rent?.length || 0) > 0)
              ? item.providers
              : (catalogMatch.providers || item.providers || { free: [], flatrate: [], rent: [] }),
          rtScore: (typeof item.rtScore === 'number' && item.rtScore > 0) ? item.rtScore : catalogMatch.rtScore,
          poster: item.poster || catalogMatch.poster,
          backdrop: item.backdrop || catalogMatch.backdrop,
          overview: item.overview || catalogMatch.overview,
        }
      : item;
    setSelected(mergedItem);
    setSubs([]);
    setSubFilter('ALL');
    setCopiedTitle(false);
    setSocial(null);
    setSocialHighlights([]);
    setExtraDetails(null);
    setLoadingDetails(true);
    setLoadingSubs(true);
    setLoadingSocial(true);

    fetch(`/api/details?id=${item.id}&mediaType=${item.mediaType}&region=${region}`)
      .then((r) => r.json())
      .then((d) => {
        if (!d) return;
        setExtraDetails({
          runtime: d.runtime || null,
          certification: d.certification || null,
          director: d.director || null,
          cast: Array.isArray(d.cast) ? d.cast : [],
          genres: Array.isArray(d.genres) ? d.genres : [],
          awards: d.awards || null,
          rtScore: typeof d.rtScore === 'number' ? d.rtScore : null,
          imdbRating: d.imdbRating || null,
          trivia: Array.isArray(d.trivia) ? d.trivia : [],
          trailerUrl: d.trailerUrl || null,
          youtubeFree: d.youtubeFree || null,
          series_status: d.series_status || null,
          tv_type: d.tv_type || d.type || null,
          in_production: typeof d.in_production === 'boolean' ? d.in_production : null,
          number_of_seasons: d.number_of_seasons || null,
          current_season: d.current_season || null,
        } as any);

        setSelected((prev) => {
          if (!prev) return prev;
          const resolvedPoster = prev.poster || (d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : prev.poster);
          const resolvedTitle = prev.title || d.title || d.name || '';
          const resolvedOrig = prev.originalTitle || d.original_title || d.original_name || resolvedTitle;
          const resolvedOverview = prev.overview || d.overview || '';
          const apiProviders = {
    free: Array.isArray(d.providers?.free) ? d.providers.free : [],
    flatrate: Array.isArray(d.providers?.flatrate) ? d.providers.flatrate : [],
    rent: Array.isArray(d.providers?.rent) ? d.providers.rent : [],
  };
  const hasApiProviders = (apiProviders.free.length + apiProviders.flatrate.length + apiProviders.rent.length) > 0;
  const prevProviders = prev.providers || { free: [], flatrate: [], rent: [] };
  const hasPrevProviders = (prevProviders.free.length + prevProviders.flatrate.length + prevProviders.rent.length) > 0;
  const resolvedProviders = hasApiProviders ? apiProviders : (hasPrevProviders ? prevProviders : apiProviders);
          return {
            ...prev,
            title: resolvedTitle,
            originalTitle: resolvedOrig,
            overview: resolvedOverview,
            poster: resolvedPoster,
            providers: resolvedProviders,
            rtScore: typeof d.rtScore === 'number' && d.rtScore > 0 ? d.rtScore : prev.rtScore,
            series_status: d.series_status ?? (prev as any)?.series_status ?? null,
            tv_type: d.tv_type ?? d.type ?? (prev as any)?.tv_type ?? null,
            in_production: typeof d.in_production === 'boolean' ? d.in_production : ((prev as any)?.in_production ?? null),
            number_of_seasons: d.number_of_seasons ?? (prev as any)?.number_of_seasons ?? null,
            current_season: d.current_season ?? (prev as any)?.current_season ?? null,
          } as any;
        });
      })
      .finally(() => setLoadingDetails(false));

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

  const handleSurprisePick = async () => {
    if (loadingRandom) return;
    setLoadingRandom(true);

    try {
      const visibleKeys = new Set(displayedItems.map((it) => `${it.mediaType}-${it?.id}`));
      const effectiveAccess = tab === 'popular' && !access ? 'streaming' : access;

      const filterCandidates = (list: MediaItem[], preferUnseenInScreen: boolean) => {
        let pool = Array.isArray(list) ? [...list] : [];
        if (tab === 'popular') {
          pool = pool.filter((it) => it.accessModel !== 'unavailable');
        }
        if (platformFilter && collectionView !== 'all') {
          const needle = platformFilter.toLowerCase();
          pool = pool.filter((it) => {
            const allProviders = [
              ...(it.providers?.free || []),
              ...(it.providers?.flatrate || []),
              ...(it.providers?.rent || []),
            ].map((p) => p.toLowerCase());
            return (allProviders || []).filter(Boolean).some((p) => p.includes(needle));
          });
        }
        if (awardsOnly) {
          pool = pool.filter(
            (it) => Boolean(it.awards && it.awards.trim().length > 2) || it.certifiedFresh || (it.rtScore || 0) >= 80
          );
        }
        if (hideWatched) {
          pool = pool.filter((it) => !watchedIds.includes(it?.id));
        }
        if (internationalOnly && collectionView === 'all') {
      const targetLang = originLang.trim().toLowerCase();
      list = list.filter((it: any) => {
        const lang = String(it?.originalLanguage || it?.original_language || '').trim().toLowerCase();
        if (targetLang) return lang === targetLang;
        return lang !== '' && lang !== 'en';
      });
    }

    if (bestRtOnly) {
          pool = pool.filter((it) => (it.rtScore || 0) >= 70 || it.certifiedFresh);
        }
        if (preferUnseenInScreen && visibleKeys.size > 0) {
          const offScreen = pool.filter((it) => !visibleKeys.has(`${it.mediaType}-${it?.id}`));
          if (offScreen.length > 0) return offScreen;
        }
        return pool;
      };

      const fetchRandomPage = async (targetPage: number) => {
        const params = new URLSearchParams({
          mediaType,
          tab: tab === 'newest' ? 'discover' : tab,
          query: debouncedQuery,
          genre,
          yearFrom,
          yearTo,
          access: effectiveAccess,
          certifiedOnly: String(certifiedOnly || bestRtOnly),
          international: String(internationalOnly),
          originLang,
          platform: platformFilter,
          page: String(targetPage),
        });
        params.set('region', region);
        const res = await fetch(`/api/catalog?${params.toString()}`);
        if (!res.ok) return null;
        return res.json();
      };

      const initialData = await fetchRandomPage(1);
      const maxPages = Math.max(1, Math.min(Number(initialData?.totalPages) || 1, 15));
      const candidatePages = [1];
      if (maxPages > 1) {
        const randPage = Math.floor(Math.random() * maxPages) + 1;
        if (!candidatePages.includes(randPage)) candidatePages.unshift(randPage);
      }

      let chosenPool: MediaItem[] = [];
      for (const p of candidatePages) {
        const pageData = p === 1 && initialData ? initialData : await fetchRandomPage(p);
        const filtered = filterCandidates(pageData?.results || [], true);
        if (filtered.length > 0) {
          chosenPool = filtered;
          break;
        }
      }

      if (chosenPool.length === 0) {
        const fallbackLocal = filterCandidates(items, true);
        chosenPool = fallbackLocal.length > 0 ? fallbackLocal : items;
      }

      if (chosenPool.length > 0) {
        const randomPick = chosenPool[Math.floor(Math.random() * chosenPool.length)];
        await openDetails(randomPick);
      }
    } finally {
      setLoadingRandom(false);
    }
  };
  const handleSelectMood = (moodId: string) => {
    setLocalVisibleLimit(16); setCollectionView('all');
    if (selectedMood === moodId) {
      setSelectedMood('');
      setGenre('');
      setBestRtOnly(false);
      return;
    }
    const preset = MOOD_PRESETS.find((m) => m?.id === moodId);
    if (!preset) return; setSelectedMood(moodId);
    setGenre(mediaType === 'movie' ? preset.movieGenre : preset.tvGenre);
    setBestRtOnly(preset.minRt);
    if (tab === 'newest' || tab === 'popular' || tab === 'weekly') setTab('discover');
  };

  const handleCopyForTv = (item: MediaItem) => {
    const label = `${item.originalTitle || item.title} (${item.year})`;
    navigator.clipboard?.writeText(label);
    setCopiedTitle(true);
    setTimeout(() => setCopiedTitle(false), 2200);
  };

  const applyQuickCollection = (preset: 'horror' | 'romance' | 'home_rt' | 'awards' | 'watchlist' | 'hyped' | 'international') => { if (preset === 'international') {
      setCollectionView('all');
      const next = !internationalOnly;
      intlAutoPagesRef.current = 0; setInternationalOnly(next);
      if (next) {
        if (tab === 'newest' || tab === 'popular' || tab === 'weekly') setTab('discover');
      } else {
        setOriginLang('');
                  setSelectedMood('');
      }
      return;
    }
    if (preset === 'watchlist') {
      setCollectionView((prev) => (prev === 'watchlist' ? 'all' : 'watchlist'));
      return;
    }
    if (preset === 'hyped') {
      setCollectionView((prev) => (prev === 'hyped' ? 'all' : 'hyped'));
      return;
    }
    setCollectionView('all');
    if (preset === 'romance') {
      setCollectionView('all');
      setGenre((prev) => { const nextG = prev === '10749' ? '' : '10749'; setSelectedMood(nextG === '10749' ? 'romance' : ''); return nextG; });
      if (tab === 'newest' || tab === 'popular' || tab === 'weekly') setTab('discover');
      return;
    }
    if (preset === 'horror') {
      setMediaType('movie');
      setGenre((prev) => { const next = prev === '27' ? '' : '27'; return next; });
    } else if (preset === 'home_rt') {
      const isActive = yearFrom === '2025' && yearTo === '2026' && access === 'flatrate' && bestRtOnly;
      if (isActive) {
        setYearFrom('');
        setYearTo('');
        setAccess('all');
        setBestRtOnly(false);
        setTab('discover');
      } else {
        setTab('discover');
        setYearFrom('2025');
        setYearTo('2026');
        setAccess('flatrate');
        setBestRtOnly(true);
      }
    } else if (preset === 'awards') {
      const nextState = !awardsOnly;
      setAwardsOnly(nextState);
      if (nextState) {
        setTab('discover');
        setYearFrom('2026');
        setYearTo('2026');
      } else {
        setYearFrom('');
        setYearTo('');
      }
    }
  };

  const filteredSubs = useMemo(() => {
    if (subFilter === 'ALL') return subs;
    return subs.filter((s) => {
      const hay = `${s.title} ${s.description}`.toUpperCase();
      if (subFilter === '1080P') return hay.includes('1080P') || hay.includes('1080');
      if (subFilter === 'WEB-DL') return hay.includes('WEB-DL') || hay.includes('WEBRIP') || hay.includes('WEB');
      if (subFilter === 'BLURAY') return hay.includes('BLURAY') || hay.includes('BDRIP') || hay.includes('BRRIP');
      return true;
    });
  }, [subs, subFilter]);

  const renderAccessBadge = (model: MediaItem['accessModel']) => {
    switch (model) {
      case 'free':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-emerald-600 dark:text-emerald-300 border border-emerald-500/30 shrink-0">
            <Gift className="w-3 h-3" /> Gratis
          </span>
        );
      case 'flatrate':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-sky-600 dark:text-sky-300 border border-sky-500/30 shrink-0">
            <CheckCircle2 className="w-3 h-3" /> Suscripción
          </span>
        );
      case 'rent':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-amber-600 dark:text-amber-300 border border-amber-500/30 shrink-0">
            <DollarSign className="w-3 h-3" /> Renta
          </span>
        );
      default:
        return (
          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] border shrink-0 ${
            isLight ? 'bg-stone-100 text-stone-600 border-stone-200' : 'bg-zinc-800/90 text-zinc-400 border-white/5'
          }`}>
            Sin MX
          </span>
        );
    }
  };

  const genresList = mediaType === 'movie' ? MOVIE_GENRES : TV_GENRES;

  const palette = isLight

    ? {
        pageBg: 'bg-stone-50 text-stone-900',
        surfaceCard: 'bg-white border-stone-200 text-stone-900 shadow-xs',
        surfacePanel: 'bg-stone-100/95 border-stone-200 text-stone-800',
        surfaceSubtle: 'bg-stone-50 border-stone-200 text-stone-800',
        surfaceInput: 'bg-white border-stone-300 text-stone-900 placeholder-stone-400',
        textPrimary: 'text-stone-900',
        textSecondary: 'text-stone-700',
        textMuted: 'text-stone-600',
        accentBadge: 'bg-rose-50 text-rose-800 border-rose-200',
        amberBadge: 'bg-amber-50 text-amber-950 border-amber-300',
      }
    : {
        pageBg: 'bg-zinc-950 text-zinc-100',
        surfaceCard: 'bg-zinc-900/75 border-white/10 text-zinc-100',
        surfacePanel: 'bg-zinc-900/90 border-white/10 text-zinc-200',
        surfaceSubtle: 'bg-zinc-950/60 border-white/10 text-zinc-200',
        surfaceInput: 'bg-zinc-900/90 border-white/10 text-white placeholder-zinc-500',
        textPrimary: 'text-zinc-100',
        textSecondary: 'text-zinc-300',
        textMuted: 'text-zinc-400',
        accentBadge: 'bg-rose-500/15 text-rose-200 border-rose-500/30',
        amberBadge: 'bg-amber-500/10 text-amber-200 border-amber-500/25',
      };

  const btnSubtle = isLight
    ? 'bg-white text-stone-700 border-stone-200/90 hover:bg-stone-100 hover:border-stone-300 shadow-xs active:scale-[0.98] transition-all duration-200'
    : 'bg-zinc-900/85 text-zinc-200 border-white/10 hover:bg-zinc-800 hover:border-white/20 shadow-xs active:scale-[0.98] transition-all duration-200';

  return (
    <div className={isLight ? 'min-h-screen bg-stone-50 text-stone-900 pb-24 sm:pb-20 selection:bg-rose-500/20 overflow-x-clip' : 'dark min-h-screen bg-zinc-950 text-zinc-100 pb-24 sm:pb-20 selection:bg-rose-500/30 selection:text-rose-200 overflow-x-clip'}>
      {/* Cabecera Mobile-First: 2 filas en telefono, 1 fila en escritorio */}
      <header className={`sticky top-0 z-40 border-b backdrop-blur-xl transition-colors duration-300 ${
        isLight ? 'border-stone-200/90 bg-white/90' : 'border-white/10 bg-zinc-950/85'
      } flex items-center justify-between gap-2`}>
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-2.5 sm:py-0 sm:h-16 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
          {/* Fila 1: Marca + Switch Peliculas/Series + Tema */}
          <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-2.5 shrink-0">
              <div className="h-10 w-10 rounded-xl overflow-hidden shrink-0 flex items-center justify-center"><img src="/logo.webp" alt="CineStream" className="h-full w-full object-contain" /></div>
              <div>
                <h1 className={`text-sm sm:text-lg font-bold tracking-tight leading-none ${isLight ? 'text-stone-900' : 'text-white'}`}>
                  CineStream
                </h1>
                <p className={`text-[10px] sm:text-[11px] mt-0.5 ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                  ¿Qué vemos hoy?
                </p>
              </div>
            </div>

            <div className={`flex items-center p-0.5 sm:p-1 rounded-full border shrink-0 ${
              isLight ? 'bg-stone-100/90 border-stone-200' : 'bg-zinc-900/90 border-white/10'
            }`}>
              <button
                onClick={() => { setCollectionView('all'); setMediaType('movie'); const m = MOOD_PRESETS.find((x) => x?.id === selectedMood); setGenre(m ? m.movieGenre : ''); }}
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-xs font-medium active:scale-[0.98] transition-all duration-200 ${
                  mediaType === 'movie' && collectionView === 'all'
                    ? (isLight ? 'bg-stone-900 text-white shadow-sm' : 'bg-white text-zinc-950 shadow-sm')
                    : (isLight ? 'text-stone-600 hover:text-stone-950' : 'text-zinc-400 hover:text-white')
                }`}
              >
                <Film className="w-3.5 h-3.5" /> Películas
              </button>
              <button
                onClick={() => { setCollectionView('all'); setMediaType('tv'); const m = MOOD_PRESETS.find((x) => x?.id === selectedMood); setGenre(m ? m.tvGenre : ''); }}
                className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full text-xs font-medium active:scale-[0.98] transition-all duration-200 ${
                  mediaType === 'tv' && collectionView === 'all'
                    ? (isLight ? 'bg-stone-900 text-white shadow-sm' : 'bg-white text-zinc-950 shadow-sm')
                    : (isLight ? 'text-stone-600 hover:text-stone-950' : 'text-zinc-400 hover:text-white')
                }`}
              >
                <Tv className="w-3.5 h-3.5" /> Series
              </button>
            </div>

            {/* Boton tema en movil */}
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Cambiar entre modo claro y oscuro"
              className={`sm:hidden flex items-center justify-center h-8 w-8 rounded-full border shrink-0 ${btnSubtle}`}
            >
              {isLight ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-300" />}
            </button>
          </div>

          {/* Fila 2 en movil / Lado derecho en escritorio: Buscador ancho + Tema escritorio */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56 lg:w-72">
              <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${isLight ? 'text-stone-400' : 'text-zinc-400'}`} />
              <input ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => { setCollectionView('all'); setQuery(e.target.value); }}
                placeholder="Buscar película, serie o título original..."
                className={`w-full border rounded-full pl-9 pr-8 py-2 sm:py-1.5 text-xs focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20 transition-all duration-200 ${
                  isLight
                    ? 'bg-stone-100 border-stone-200 text-stone-900 placeholder-stone-400'
                    : 'bg-zinc-900/90 border-white/10 text-white placeholder-zinc-500'
                }`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Cambiar entre modo claro y oscuro"
              title={isLight ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro'}
              className={`hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium shrink-0 ${btnSubtle}`}
            >
              {isLight ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-indigo-300" />}
              <span>{isLight ? 'Claro' : 'Oscuro'}</span>
            </button>
              <SupportButtons variant="header" />
              <button
                type="button"
                onClick={() => navigateEditorial(isEditorialView ? '/' : '/editorial')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition shrink-0 touch-manipulation ${
                  isEditorialView
                    ? 'bg-zinc-950 border-zinc-900 text-amber-300 hover:bg-zinc-800 shadow-sm'
                    : btnSubtle
                }`}
              >
                {isEditorialView ? 'Catálogo' : 'Editorial'}
              </button>
            <div className="ml-auto flex items-center gap-2 shrink-0">
            {authUser ? (
              <button
                type="button"
                onClick={() => setUserPanelOpen(true)}
                title="Abrir panel de usuario"
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition touch-manipulation ${
                  isLight
                    ? 'bg-stone-100 border-stone-200 text-stone-700 hover:bg-stone-200'
                    : 'bg-zinc-900 border-white/10 text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                {(() => {
                  const av = getCinemaAvatar(authUser.user_metadata?.avatar_id as string | undefined);
                  const displayName = (authUser.user_metadata?.full_name as string | undefined)?.trim() || authUser.email?.split('@')[0] || 'Cuenta';
                  return (
                    <span className="inline-flex items-center gap-1.5">
                      {av && <span className="text-sm leading-none">{av.emoji}</span>}
                      <span>{displayName}</span>
                    </span>
                  );
                })()}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition touch-manipulation"
              >
                Iniciar sesión
              </button>
            )}
          </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-4 sm:space-y-5">
        {/* Colecciones Rápidas + Selector Aleatorio */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={handleSurprisePick}
            disabled={loadingRandom}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold whitespace-nowrap bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-70 text-white shadow-md shadow-indigo-600/25 active:scale-[0.98] transition-all duration-200 shrink-0"
          >
            {loadingRandom ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Dices className="w-3.5 h-3.5" />}
            {loadingRandom ? 'Buscando...' : 'Recomiéndame algo'}
          </button>

          <button
            type="button"
            onClick={() => applyQuickCollection('international')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
              internationalOnly && collectionView === 'all'
                ? 'bg-gradient-to-r from-cyan-600 via-teal-600 to-emerald-600 border-cyan-300/60 text-white shadow-md shadow-cyan-600/25'
                : (isLight
                  ? 'bg-white border-cyan-200/90 text-cyan-900 hover:bg-cyan-50/70'
                  : 'bg-zinc-900/85 border-cyan-500/25 text-cyan-200 hover:bg-cyan-950/40')
            }`}
          >
            <Globe className={`w-3.5 h-3.5 ${internationalOnly && collectionView === 'all' ? 'text-white' : 'text-cyan-400'}`} />
            <span>Internacionales</span>
          </button>

          <button
            type="button"
            onClick={() => applyQuickCollection('home_rt')}
            className={`px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
              bestRtOnly && access === 'flatrate' && collectionView === 'all'
                ? 'bg-gradient-to-r from-rose-600 to-orange-600 border-rose-400/60 text-white shadow-md shadow-rose-600/25'
                : btnSubtle
            }`}
          >
            Recién en Streaming
          </button>

          <button
            type="button"
            onClick={() => applyQuickCollection('awards')}
            className={`px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
              awardsOnly && collectionView === 'all'
                ? 'bg-gradient-to-r from-amber-400 to-yellow-500 border-amber-300 text-zinc-950 font-semibold shadow-md shadow-amber-500/20'
                : btnSubtle
            }`}
          >
            Temporada de Premios
          </button>

          <button
            type="button"
            onClick={() => { applyQuickCollection('hyped'); loadGlobalHyped(); }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
              collectionView === 'hyped'
                ? 'bg-gradient-to-r from-orange-500 via-amber-500 to-rose-600 border-amber-300/70 text-zinc-950 shadow-md shadow-orange-500/30'
                : (isLight
                  ? 'bg-amber-50/90 border-amber-300/80 text-amber-900 hover:bg-amber-100/80'
                  : 'bg-zinc-900/85 border-amber-500/30 text-amber-200 hover:bg-amber-950/40')
            }`}
          >
            <Flame className={`w-3.5 h-3.5 ${collectionView === 'hyped' ? 'fill-zinc-950 text-zinc-950' : 'text-orange-400'}`} />
            <span>Más Hypeadas</span>
            <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
              collectionView === 'hyped' ? 'bg-black/20 text-zinc-950' : 'bg-orange-500/20 text-orange-400'
            }`}>
              {Object.keys(hypedItems).length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => applyQuickCollection('watchlist')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-full text-xs font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
              collectionView === 'watchlist'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-600 border-emerald-400/60 text-white shadow-md shadow-emerald-600/25'
                : btnSubtle
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" /> Mi Lista ({watchlist.length})
          </button>
        </div>

                                {/* Selector de Mood (Estado de ánimo) */}
        <div className={`p-2.5 sm:p-3 rounded-2xl border space-y-2 ${
          isLight ? 'bg-white/90 border-stone-200/90 shadow-xs' : 'bg-zinc-900/55 border-white/10'
        }`}>
          <div className="flex items-center justify-between px-1">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${
              isLight ? 'text-stone-500' : 'text-zinc-400'
            }`}>
              ¿De qué humor estás hoy?
            </span>
            {selectedMood && (
              <button
                type="button"
                onClick={() => handleSelectMood(selectedMood)}
                className="text-[11px] text-rose-400 hover:underline font-medium"
              >
                Quitar mood
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {MOOD_PRESETS.map((mood) => {
              const active = selectedMood === mood?.id && collectionView === 'all';
              return (
                <button
                  key={mood?.id}
                  type="button"
                  onClick={() => handleSelectMood(mood?.id)}
                  title={mood.description}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
                    active
                      ? 'bg-gradient-to-r from-violet-600 via-fuchsia-600 to-rose-600 border-fuchsia-300/60 text-white shadow-sm shadow-fuchsia-600/25'
                      : btnSubtle
                  }`}
                >
                  <span className="text-sm leading-none">{mood.emoji}</span>
                  <span>{mood.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Banner Distintivo cuando está activa la sección Internacionales */}
        {internationalOnly && collectionView === 'all' && (
          <div className={`px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 text-xs ${
            isLight
              ? 'bg-gradient-to-r from-cyan-50 via-teal-50/80 to-emerald-50/60 border-cyan-200 text-cyan-950'
              : 'bg-gradient-to-r from-cyan-950/55 via-teal-950/35 to-emerald-950/30 border-cyan-500/30 text-cyan-100'
          }`}>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
              <span>
                <strong>Cine Internacional:</strong> Producciones fuera de Hollywood en su idioma original.
              </span>
            </div>

            <select
              value={originLang}
              onChange={(e) => setOriginLang(e.target.value)}
              aria-label="Filtrar por idioma o país"
              className={`rounded-xl px-2.5 py-1.5 text-xs border focus:outline-none focus:border-cyan-400 ${
                isLight
                  ? 'bg-white border-cyan-300 text-cyan-950'
                  : 'bg-zinc-950/90 border-cyan-500/35 text-cyan-100'
              }`}
            >
              {INTERNATIONAL_LANGS.map((lang) => (
                <option key={lang?.id || 'all-intl'} value={lang?.id}>
                  {lang.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Banner Distintivo cuando está activa la sección Más Hypeadas */}
        {collectionView === 'hyped' && (
          <div className={`px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            isLight
              ? 'bg-gradient-to-r from-amber-50 via-orange-50/80 to-rose-50/60 border-amber-300 text-amber-950'
              : 'bg-gradient-to-r from-orange-950/55 via-amber-950/35 to-rose-950/30 border-amber-500/35 text-amber-100'
          }`}>
            <div className="flex items-center gap-2">
              <Flame className="w-4 h-4 text-orange-400 fill-orange-400 shrink-0" />
              <span>
                <strong>Apartado Más Hypeadas:</strong> Ranking general de títulos más hypeados por toda la comunidad.
              </span>
            </div>
            <span className="text-[10px] sm:text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-400/30">
              Top Hype Global
            </span>
          </div>
        )}

        {heroItem && !loading && (
          <section className={`relative overflow-hidden rounded-2xl border ${
            isLight
              ? 'border-stone-200 bg-white shadow-sm'
              : 'border-zinc-800/80 bg-zinc-900/95 shadow-xl'
          }`}>
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="relative z-10 flex flex-col justify-center gap-2.5 p-4 sm:p-7 md:col-span-7 space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs">
                  <span className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full font-semibold border ${
                    isLight
                      ? 'bg-rose-600/12 border-rose-500/35 text-rose-800'
                      : 'bg-rose-500/25 border-rose-400/40 text-rose-200'
                  }`}>
                    Mejor reseñada
                  </span>
                  <span className={`font-semibold ${isLight ? 'text-stone-700' : 'text-zinc-300'}`}>{heroItem.year}</span>
                  <span className={`font-bold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>{Number(heroItem.rtScore) > 0 ? `RT ${Number(heroItem.rtScore)}%` : ((heroItem as any)?.imdbRating ? `IMDb ${(heroItem as any).imdbRating}` : '')}</span>
                  <span className={`font-semibold inline-flex items-center gap-1 ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>
                    <Star className={`w-3.5 h-3.5 ${isLight ? 'fill-amber-600 text-amber-600' : 'fill-amber-400 text-amber-400'}`} /> {heroItem.imdbRating}
                  </span>
                  {getCommunityRating(heroItem) && (
                    <span
                      title={`Calificación de usuarios CineStream (${getCommunityRating(heroItem)!.count} reseñas)`}
                      className={`font-bold inline-flex items-center gap-1 ${isLight ? 'text-violet-700' : 'text-violet-300'}`}
                    >
                      CS ★ {getCommunityRating(heroItem)!.avg} ({getCommunityRating(heroItem)!.count})
                    </span>
                  )}
                </div>

                <div>
                  <h2 className={`text-xl sm:text-3xl font-bold tracking-tight leading-snug ${
                    isLight ? 'text-stone-950' : 'text-white'
                  }`}>
                    {heroItem.title}
                  </h2>
                  {heroItem.originalTitle && heroItem.originalTitle !== heroItem.title && (
                    <p className={`text-[11px] sm:text-sm italic mt-0.5 line-clamp-1 ${
                      isLight ? 'text-stone-600' : 'text-zinc-400'
                    }`}>
                      {heroItem.originalTitle}
                    </p>
                  )}
                </div>

                <p className={`text-xs sm:text-sm line-clamp-3 leading-relaxed ${
                  isLight ? 'text-stone-700' : 'text-zinc-300'
                }`}>
                  {heroItem.overview}
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => openDetails(heroItem)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold active:scale-[0.98] transition-all duration-200 shadow-md ${
                      isLight
                        ? 'bg-stone-900 text-white hover:bg-stone-800'
                        : 'bg-white text-zinc-950 hover:bg-zinc-200 shadow-lg'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" /> Ver ficha
                  </button>
                  <button
                    type="button"
                    onClick={() => setHeroSeed((s) => s + 1)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium active:scale-[0.98] transition-all duration-200 ${
                      isLight
                        ? 'bg-stone-100 hover:bg-stone-200 text-stone-800 border-stone-300'
                        : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" /> Otra
                  </button>
                  {renderAccessBadge(heroItem.accessModel)}
                </div>
              </div>

              <div className="relative min-h-[210px] sm:min-h-[290px] md:col-span-5">
                <img
                  src={heroItem.backdrop || heroItem.poster || ''}
                  alt={heroItem.title}
                  fetchPriority="high"
                  decoding="async"
                  className={`h-full w-full object-cover object-top transition-opacity duration-300 ${
                    isLight ? 'opacity-100' : 'opacity-95'
                  }`}
                />
                <div className={`pointer-events-none absolute inset-0 ${
                  isLight
                    ? 'bg-gradient-to-t from-white/55 via-transparent to-transparent md:bg-gradient-to-r md:from-white md:via-white/20 md:to-transparent'
                    : 'bg-gradient-to-t from-zinc-900/75 via-transparent to-transparent md:bg-gradient-to-r md:from-zinc-900/95 md:via-zinc-900/20 md:to-transparent'
                }`} />
              </div>
            </div>
          </section>
        )}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 mt-4 mb-6">
          <HeroMixedCarousel
            movies={(items || []).slice(0, 6).map((m: any) => ({
              id: String(m.id ?? m.title),
              title: String(m.title ?? ""),
              subtitle: String(m.overview ?? ""),
              image: String(m.backdrop || m.poster || "/og-cinestream.jpg"),
              badge: m.year ? `Destacada · ${m.year}` : "Destacada",
              onOpen: () => openDetails(m),
            })) as HeroMovieSlide[]}
            onOpenArticle={(slug) => {
              window.history.pushState({}, "", `/editorial/${slug}`);
              window.dispatchEvent(new PopStateEvent("popstate"));
            }}
          />
        </div>

        {/* Pestañas principales */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {[
            { id: 'newest', label: 'Recién llegadas', icon: Sparkles },
            { id: 'popular', label: 'Top Popular Hoy', icon: Flame },
            { id: 'weekly', label: 'Top Semanal', icon: TrendingUp },
            { id: 'top_rated', label: 'Top Histórico', icon: Trophy },
            { id: 'discover', label: 'Catálogo (1920–2026)', icon: Calendar },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item?.id && collectionView === 'all';
            return (
              <button
                key={item?.id}
                onClick={() => { setCollectionView('all'); setTab(item.id as any); }}
                className={`flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 rounded-full text-xs font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-rose-600 to-orange-600 border-rose-400/60 text-white shadow-md shadow-rose-600/25'
                    : btnSubtle
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Filtro directo por plataforma de streaming en México */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {STREAMING_PLATFORMS.map((plat) => {
            const active = platformFilter === plat?.id;
            return (
              <button
                key={plat?.id || 'all-plat'}
                type="button"
                onClick={() => setPlatformFilter(plat?.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap border active:scale-[0.98] transition-all duration-200 shrink-0 ${
                  active
                    ? 'bg-gradient-to-r from-sky-600 to-cyan-600 border-sky-400/60 text-white shadow-xs'
                    : btnSubtle
                }`}
              >
                {plat.label}
              </button>
            );
          })}
        </div>

        {/* Barra de Filtros Colapsable en Movil, Expandida en Escritorio */}
        <section className={`p-3.5 sm:p-4 rounded-2xl border space-y-3 ${
          isLight ? 'bg-white border-stone-200 shadow-xs' : 'bg-zinc-900/60 border-white/10'
        }`}>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((v) => !v)}
              className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wider sm:cursor-default ${
                isLight ? 'text-stone-700' : 'text-zinc-300'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-rose-500" />
              <span>Filtros</span>
              {activeFiltersCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-rose-600 text-white">
                  {activeFiltersCount}
                </span>
              )}
              <span className="sm:hidden text-zinc-400">
                {mobileFiltersOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </span>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setHideWatched(!hideWatched)}
                className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-medium border active:scale-[0.98] transition-all duration-200 ${
                  hideWatched
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-xs'
                    : btnSubtle
                }`}
              >
                {hideWatched ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span className="hidden xs:inline">{hideWatched ? 'Ocultando' : 'Ocultar vistas'}</span>
              </button>

              <div className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] sm:text-xs ${btnSubtle}`}>
                <select
                  aria-label="Fuente de calificación"
                  value={ratingSource}
                  onChange={(e) => {
                    const next = e.target.value as 'all' | 'rt' | 'imdb' | 'cinestream';
                    setRatingSource(next);
                    if (next === 'all') setRatingMin('');
                    else if (next === 'rt') setRatingMin('70');
                    else if (next === 'imdb') setRatingMin('7');
                    else setRatingMin('3.5');
                  }}
                  className="bg-transparent focus:outline-none cursor-pointer font-medium"
                >
                  <option value="all" className="text-zinc-900">Calif.: Todas</option>
                  <option value="rt" className="text-zinc-900">RT</option>
                  <option value="imdb" className="text-zinc-900">IMDb</option>
                  <option value="cinestream" className="text-zinc-900">CineStream</option>
                </select>
                {ratingSource !== 'all' && (
                  <select
                    aria-label="Calificación mínima"
                    value={ratingMin}
                    onChange={(e) => setRatingMin(e.target.value)}
                    className="bg-transparent focus:outline-none cursor-pointer font-semibold border-l border-current/20 pl-1.5"
                  >
                    {ratingSource === 'rt' ? (
                      <>
                        <option value="60" className="text-zinc-900">60%+</option>
                        <option value="70" className="text-zinc-900">70%+</option>
                        <option value="80" className="text-zinc-900">80%+</option>
                        <option value="90" className="text-zinc-900">90%+</option>
                      </>
                    ) : ratingSource === 'imdb' ? (
                      <>
                        <option value="6" className="text-zinc-900">6.0+</option>
                        <option value="7" className="text-zinc-900">7.0+</option>
                        <option value="8" className="text-zinc-900">8.0+</option>
                        <option value="8.5" className="text-zinc-900">8.5+</option>
                      </>
                    ) : (
                      <>
                        <option value="1.5" className="text-zinc-900">1.5+</option>
                        <option value="2.5" className="text-zinc-900">2.5+</option>
                        <option value="3.5" className="text-zinc-900">3.5+</option>
                        <option value="4" className="text-zinc-900">4.0+</option>
                        <option value="4.5" className="text-zinc-900">4.5+</option>
                      </>
                    )}
                  </select>
                )}
              </div>

              <button
                type="button"
                onClick={() => { const next = !bestRtOnly; setBestRtOnly(next); if (next && tab === 'newest') { setTab('discover'); if (!yearFrom) setYearFrom('2025'); if (!yearTo) setYearTo('2026'); } }}
                className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-1 rounded-full text-[11px] sm:text-xs font-semibold border active:scale-[0.98] transition-all duration-200 ${
                  bestRtOnly
                    ? 'bg-gradient-to-r from-rose-600 to-orange-600 border-rose-400/60 text-white shadow-xs'
                    : (isLight
                      ? 'bg-rose-50/90 border-rose-200 text-rose-700 hover:bg-rose-100'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-300 hover:bg-rose-500/25')
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Top RT</span>
                <span className="hidden md:inline">Rotten Tomatoes</span>
              </button>
            </div>
          </div>

          <div className={`${mobileFiltersOpen ? 'grid' : 'hidden'} sm:grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3 pt-1 sm:pt-0`}>
            <div>
              <label className={`block text-[11px] mb-1 ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>Género</label>
              <select
                value={genre}
                onChange={(e) => { setGenre(e.target.value); }}
                className={`w-full border rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-rose-500 transition ${
                  isLight ? 'bg-stone-50 border-stone-200 text-stone-900' : 'bg-zinc-950 border-white/10 text-white'
                }`}
              >
                {genresList.map((g) => (
                  <option key={g?.id} value={g?.id}>{g.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className={`block text-[11px] mb-1 ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>País</label>
              <select
                aria-label="País"
                value={region}
                onChange={(e) => {
                  const next: 'MX' | 'US' | 'ES' = e.target.value === 'US' || e.target.value === 'ES' ? e.target.value : 'MX';
                  setRegion(next);
                  setPage(1);
                }}
                className={`w-full rounded-xl border px-3 py-2 text-xs outline-none transition ${isLight ? 'border-stone-300 bg-white text-stone-900' : 'border-zinc-700 bg-zinc-900 text-zinc-100'}`}
              >
                <option value="MX">México (MX)</option>
                <option value="US">Estados Unidos (US)</option>
                <option value="ES">España (ES)</option>
              </select>
            </div>

            <div>
              <label className={`block text-[11px] mb-1 ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>Acceso ({region})</label>
              <select
                value={access}
                onChange={(e) => setAccess(e.target.value)}
                className={`w-full border rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-rose-500 transition ${
                  isLight ? 'bg-stone-50 border-stone-200 text-stone-900' : 'bg-zinc-950 border-white/10 text-white'
                }`}
              >
                <option value="">Todos</option>
                <option value="free">Gratis / Anuncios</option>
                <option value="flatrate">Suscripción</option>
                <option value="rent">Renta / Compra</option>
              </select>
            </div>

            <div>
              <label className={`block text-[11px] mb-1 ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>Desde año</label>
              <input
                type="number" inputMode="numeric" min="1920" max="2026" placeholder="Ej. 1990"
                value={yearFrom} onChange={(e) => setYearFrom(e.target.value)}
                className={`w-full border rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-rose-500 transition ${
                  isLight ? 'bg-stone-50 border-stone-200 text-stone-900' : 'bg-zinc-950 border-white/10 text-white'
                }`}
              />
            </div>

            <div>
              <label className={`block text-[11px] mb-1 ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>Hasta año</label>
              <input
                type="number" inputMode="numeric" min="1920" max="2026" placeholder="Ej. 2026"
                value={yearTo} onChange={(e) => setYearTo(e.target.value)}
                className={`w-full border rounded-xl px-2.5 py-2 text-xs focus:outline-none focus:border-rose-500 transition ${
                  isLight ? 'bg-stone-50 border-stone-200 text-stone-900' : 'bg-zinc-950 border-white/10 text-white'
                }`}
              />
            </div>

            <div className="flex items-end">
              <button
                onClick={() => setCertifiedOnly(!certifiedOnly)}
                className={`w-full flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl text-xs font-medium border active:scale-[0.98] transition-all duration-200 ${
                  certifiedOnly
                    ? 'bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300 shadow-xs'
                    : btnSubtle
                }`}
              >
                <Award className="w-4 h-4 shrink-0" /> <span className="truncate">Certified Fresh</span>
              </button>
            </div>

            <div className="flex items-end">
              <button
                onClick={() => { setGenre('');
                  setAccess('');
                  setPlatformFilter('');
                  setYearFrom('');
                  setYearTo('');
                  setCertifiedOnly(false);
                  setBestRtOnly(false);
                  setRatingSource('all');
                  setRatingMin('');
                  setAwardsOnly(false);
                  setInternationalOnly(false);
                  setOriginLang('');
                  setSelectedMood('');
                  setCollectionView('all');
                  setQuery('');
                }}
                className={`w-full py-2 px-2.5 rounded-xl text-xs border ${btnSubtle}`}
              >
                Limpiar todo
              </button>
            </div>
          </div>
        </section>

        <AdBanner slotId="1000000001" format="horizontal" />

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs">{error}</div>
        )}

        {loading && collectionView === 'all' ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className={`aspect-[2/3] rounded-2xl border animate-pulse ${
                isLight ? 'bg-stone-200/80 border-stone-200' : 'bg-zinc-900/80 border-white/5'
              }`} />
            ))}
          </div>
        ) : displayedItems.length === 0 ? (
          <div className={`p-8 sm:p-10 rounded-3xl border text-center space-y-3 ${
            isLight ? 'bg-white border-stone-200' : 'bg-zinc-900/50 border-white/10'
          }`}>
            <p className="text-sm font-semibold">
              {collectionView === 'watchlist'
                ? 'Tu lista «Por ver» todavía está vacía'
                : collectionView === 'hyped'
                  ? 'Aún no has hypeado ninguna película o serie'
                  : 'No se encontraron títulos con estos filtros'}
            </p>
            <p className={`text-xs ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
              {collectionView === 'watchlist'
                ? 'Usa el icono de marcador en cualquier película o serie para guardarla aquí.'
                : collectionView === 'hyped'
                  ? 'Toca el botón de fuego (Hype) en cualquier tarjeta o ficha para subirla a este ranking.'
                  : 'Prueba limpiando la plataforma, el género o cargando más resultados.'}
            </p>
          </div>
        ) : (
          <>
            <div className={collectionView === 'watchlist' ? 'flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-2 -mx-3 px-3 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 sm:gap-5' : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 sm:gap-5'}>
              {displayedItems.filter((it): it is MediaItem => Boolean(it && it.id !== undefined)).slice(0, collectionView === 'all' ? undefined : localVisibleLimit).map((item, idx) => {
                const saved = isInWatchlist(item);
                const watched = isWatched(item.id);
                return (
                  <article
                    key={`${item.id}-${idx}`}
                    onClick={() => openDetails(item)}
                    className={`group cursor-pointer rounded-2xl border overflow-hidden hover:-translate-y-1 active:scale-[0.99] transition-all duration-300 flex flex-col ${collectionView === 'watchlist' ? 'shrink-0 w-[44vw] max-w-[190px] snap-start sm:w-auto sm:max-w-none' : ''} ${
                      watched ? 'opacity-65' : ''
                    } ${(isLight
                          ? 'bg-white border-stone-200 hover:border-rose-500/50 shadow-sm hover:shadow-md'
                          : 'bg-zinc-900/70 border-white/10 hover:border-rose-500/50 hover:shadow-xl hover:shadow-black/50')
                    }`}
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
                        <div className="w-full h-full flex items-center justify-center text-zinc-500 text-xs p-3 text-center">
                          {item.title}
                        </div>
                      )}

                      <div className="absolute top-2 right-2 flex items-center gap-1 sm:gap-1.5 z-10">
                        <button
                          type="button"
                          onClick={(e) => handleHype(item, e)}
                          title={getHypeScore(item) > 0 ? `Hype: ${getHypeScore(item)} (toca para subir más)` : 'Hypear título'}
                          className={`h-8 sm:h-7 px-2 rounded-full backdrop-blur-md border flex items-center gap-1 text-[11px] font-bold active:scale-[0.92] transition ${
                            getHypeScore(item) > 0
                              ? 'bg-gradient-to-r from-orange-500 to-amber-500 border-amber-300 text-zinc-950 shadow-sm'
                              : 'bg-black/65 border-white/20 text-orange-300 hover:bg-black'
                          }`}
                        >
                          <Flame className={`w-3.5 h-3.5 ${getHypeScore(item) > 0 ? 'fill-zinc-950 text-zinc-950' : ''}`} />
                          {getHypeScore(item) > 0 && <span>{getHypeScore(item)}</span>}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => toggleWatched(item.id, e)}
                          title={watched ? 'Marcar como no vista' : 'Marcar como ya vista'}
                          className={`h-8 w-8 sm:h-7 sm:w-7 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-[0.92] transition ${
                            watched
                              ? 'bg-emerald-500 border-emerald-400 text-zinc-950'
                              : 'bg-black/65 border-white/20 text-white hover:bg-black'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => toggleWatchlist(item, e)}
                          title={saved ? 'Quitar de Mi Lista' : 'Guardar en Mi Lista'}
                          className={`h-8 w-8 sm:h-7 sm:w-7 rounded-full backdrop-blur-md border flex items-center justify-center active:scale-[0.92] transition ${
                            saved
                              ? 'bg-rose-600 border-rose-400 text-white'
                              : 'bg-black/65 border-white/20 text-white hover:bg-black'
                          }`}
                        >
                          <Bookmark className={`w-3.5 h-3.5 ${saved ? 'fill-white' : ''}`} />
                        </button>
                      </div>

                      {collectionView === 'hyped' && (
                        <div className="absolute top-2 left-2 flex items-center gap-1.5">
                          <div className="px-2 py-0.5 rounded-full bg-gradient-to-r from-orange-600 to-amber-500 text-zinc-950 text-[10px] font-extrabold flex items-center gap-1 shadow">
                            <Flame className="w-3 h-3 fill-zinc-950" /> #{idx + 1} · {getHypeScore(item)} Hype
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => adminRemoveHypedItem(Number(item.id), e)}
                              title="Admin: quitar del ranking global"
                              className="px-2 py-0.5 rounded-full bg-red-600/90 hover:bg-red-600 text-white text-[10px] font-bold shadow"
                            >
                              Quitar
                            </button>
                          )}
                        </div>
                      )}

                      {(tab === 'popular' || tab === 'weekly' || tab === 'top_rated' || bestRtOnly) && idx < 10 && collectionView === 'all' && (
                        <div className="absolute top-2 left-2 h-6 w-6 sm:h-7 sm:w-7 rounded-full bg-black/80 backdrop-blur-md border border-white/20 flex items-center justify-center text-[11px] sm:text-xs font-bold text-white">
                          #{idx + 1}
                        </div>
                      )}

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-transparent p-2.5 sm:p-3 pt-8 sm:pt-10 flex items-center justify-between">
                        <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold">
                          <span className="text-rose-400">{typeof item.rtScore === 'number' && item.rtScore > 0 ? `RT ${item.rtScore}%` : ((item as any)?.imdbRating ? `IMDb ${(item as any).imdbRating}` : 'RT —')}</span>
                          <span className="text-amber-400 flex items-center gap-0.5">
                            <Star className="w-3 h-3 fill-amber-400" /> {item.imdbRating}
                          </span>
                          {getCommunityRating(item) && (
                            <span
                              title={`Usuarios CineStream (${getCommunityRating(item)!.count} reseñas)`}
                              className="text-violet-300 font-bold"
                            >
                              CS {getCommunityRating(item)!.avg}
                            </span>
                          )}
                        </div>
                        {getTvStatusBadge(item) && (
                          <span className="mr-1.5 rounded bg-amber-500/95 px-1.5 py-0.5 text-[10px] font-bold text-zinc-950">
                            {getTvStatusBadge(item)}
                          </span>
                        )}
                        <span className="text-[10px] sm:text-[11px] text-zinc-300 font-medium">{item.year}</span>
                      </div>
                    </div>

                    <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between space-y-2">
                      <div>
                        <h2 className={`text-xs sm:text-sm font-semibold line-clamp-1 group-hover:text-rose-500 transition ${
                          isLight ? 'text-stone-900' : 'text-white'
                        }`}>
                          {item.title}
                        </h2>
                        {item.originalTitle && item.originalTitle !== item.title && (
                          <p className={`text-[10px] sm:text-[11px] italic line-clamp-1 mt-0.5 ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                            {item.originalTitle}
                          </p>
                        )}
                        <p className={`text-[11px] sm:text-xs line-clamp-2 mt-1 hidden sm:block ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
                          {item.overview}
                        </p>
                      </div>

                      <div className={`pt-1.5 sm:pt-2 border-t flex items-center justify-between gap-1.5 ${
                        isLight ? 'border-stone-100' : 'border-white/5'
                      }`}>
                        {renderAccessBadge(item.accessModel)}
                        <span className={`text-[10px] sm:text-[11px] truncate max-w-[85px] sm:max-w-[115px] ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                          {(item.providers?.free?.[0] || item.providers?.flatrate?.[0] || item.providers?.rent?.[0]) || 'Ficha'}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {collectionView === 'all' && (page < totalPages || (internationalOnly && displayedItems.length < 8 && !loadingMore)) ? (
              <div className="flex justify-center pt-5">
                <button
                  type="button"
                  onClick={() => fetchCatalog(page + 1, true)}
                  disabled={loadingMore}
                  className={`flex items-center gap-2 px-6 py-3 rounded-full font-semibold text-xs active:scale-[0.98] transition-all duration-200 disabled:opacity-50 shadow-lg ${
                    isLight ? 'bg-stone-900 text-white hover:bg-stone-800' : 'bg-white text-zinc-950 hover:bg-zinc-200'
                  }`}
                >
                  {loadingMore ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Cargando más...</>
                  ) : (
                    <>Cargar más resultados <ChevronRight className="w-4 h-4" /></>
                  )}
                </button>
              </div>
            ) : collectionView !== 'all' && displayedItems.length > localVisibleLimit ? (
              <div className="flex justify-center pt-5">
                <button
                  type="button"
                  onClick={() => setLocalVisibleLimit((n) => n + 16)}
                  className={`flex items-center gap-2 px-6 py-3 rounded-full font-semibold text-xs active:scale-[0.98] transition-all duration-200 shadow-lg ${
                    isLight ? 'bg-stone-900 text-white hover:bg-stone-800' : 'bg-white text-zinc-950 hover:bg-zinc-200'
                  }`}
                >
                  Mostrar más ({displayedItems.length - localVisibleLimit} restantes) <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            ) : null}
          </>
        )}

        <AdBanner slotId="1000000002" format="auto" />

        <footer className={`relative z-20 mt-10 border-t pt-6 text-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left ${
          isLight ? 'border-stone-200 text-stone-500' : 'border-white/10 text-zinc-400'
        }`}>
          <p>CineStream · Catálogo y disponibilidad orientativa.</p>
          <div className="relative z-20 pointer-events-auto flex flex-wrap items-center justify-center gap-4">
            {([
              ['/quienes-somos.html', 'Quiénes somos'],
              ['/privacidad.html', 'Privacidad'],
              ['/terminos.html', 'Términos'],
              ['/cookies.html', 'Cookies'],
              ['/contacto.html', 'Contacto'],
            ] as const).map(([href, label]) => (
              <a key={href} href={href} target="_self" onClick={(e) => { e.stopPropagation(); }} className="relative z-20 pointer-events-auto hover:text-rose-500 transition">
                {label}
              </a>
            ))}
          </div>
        </footer>
      </main>

      {/* Barra inferior rapida para movil */}
      <nav
        aria-label="Navegación rápida móvil"
        className={`sm:hidden fixed bottom-0 inset-x-0 z-30 border-t backdrop-blur-xl px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] flex items-center justify-around gap-1 select-none ${
          isLight
            ? 'bg-white/95 border-stone-200 text-stone-700 shadow-lg'
            : 'bg-zinc-950/95 border-white/10 text-zinc-300 shadow-2xl'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setCollectionView('all');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition touch-manipulation active:scale-[0.97] ${
            isLight ? 'hover:bg-stone-100 text-stone-900' : 'hover:bg-zinc-900 text-white'
          }`}
        >
          <span>Explorar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => searchInputRef.current?.focus(), 180);
          }}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition touch-manipulation active:scale-[0.97] ${
            isLight ? 'hover:bg-stone-100 text-stone-700' : 'hover:bg-zinc-900 text-zinc-200'
          }`}
        >
          <span>Buscar</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setCollectionView('watchlist');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition touch-manipulation active:scale-[0.97] ${
            collectionView === 'watchlist'
              ? 'bg-rose-600 text-white'
              : isLight
                ? 'hover:bg-stone-100 text-rose-700'
                : 'hover:bg-zinc-900 text-rose-300'
          }`}
        >
          <span>Por ver ({watchlist.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (typeof setMobileFiltersOpen === 'function') setMobileFiltersOpen((prev: boolean) => !prev);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className={`flex-1 flex flex-col items-center justify-center py-1.5 rounded-xl text-[11px] font-semibold transition touch-manipulation active:scale-[0.97] ${
            mobileFiltersOpen
              ? 'bg-rose-600 text-white'
              : isLight
                ? 'hover:bg-stone-100 text-stone-700'
                : 'hover:bg-zinc-900 text-zinc-200'
          }`}
        >
          <span>Filtros</span>
        </button>
      </nav>

      {/* Modal Bottom-Sheet en Movil / Centrado en Escritorio */}
      {selected && (
        <div
          onClick={() => setSelected(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`relative w-full max-w-3xl rounded-t-3xl sm:rounded-3xl ${isLight ? 'bg-white text-stone-900 border-stone-200' : 'bg-zinc-900 text-zinc-100 border-white/15'} border-t sm:border overflow-hidden shadow-2xl max-h-[90dvh] overscroll-contain flex flex-col`}
          >
            <div className={`relative h-44 sm:h-60 ${isLight ? 'bg-stone-200' : 'bg-zinc-950'} shrink-0`}>
              {selected.backdrop && (
                <img
                  src={selected.backdrop}
                  alt={selected.title}
                  className="w-full h-full object-cover opacity-50"
                />
              )}
              <div className={`absolute inset-0 bg-gradient-to-t ${isLight ? 'from-white via-white/80 to-stone-900/15' : 'from-zinc-900 via-zinc-900/55 to-transparent'}`} />
              <button
                onClick={() => setSelected(null)}
                aria-label="Cerrar ficha"
                className="absolute top-3.5 right-3.5 h-10 w-10 sm:h-9 sm:w-9 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black active:scale-[0.95] transition"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="absolute bottom-3.5 left-4 right-4 sm:bottom-4 sm:left-6 sm:right-6 flex items-end gap-3.5 sm:gap-4">
                {selected.poster && (
                  <img
                    src={selected.poster}
                    alt={selected.title}
                    className={`w-20 sm:w-28 rounded-xl shadow-xl border ${isLight ? 'border-white' : 'border-white/15'} shrink-0`}
                  />
                )}
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <span className={`text-[11px] sm:text-xs px-2 py-0.5 rounded ${isLight ? 'bg-stone-900/75 text-white' : 'bg-white/10 text-zinc-200'}`}>{selected.year}</span>
                    <span className={`text-[11px] sm:text-xs font-bold ${isLight ? 'text-rose-700' : 'text-rose-400'}`}>{typeof selected.rtScore === 'number' && selected.rtScore > 0 ? `RT ${selected.rtScore}%` : ''}</span>
                    <span className={`text-[11px] sm:text-xs font-bold ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>★ {selected.imdbRating}</span>
                    {getCommunityRating(selected) && (
                      <span
                        title={`Calificación de usuarios CineStream (${getCommunityRating(selected)!.count} reseñas)`}
                        className={`text-[11px] sm:text-xs font-bold ${isLight ? 'text-violet-700' : 'text-violet-300'}`}
                      >
                        CS ★ {getCommunityRating(selected)!.avg} ({getCommunityRating(selected)!.count})
                      </span>
                    )}
                  </div>
                  <h3 className={`text-base sm:text-2xl font-bold ${isLight ? 'text-stone-900' : 'text-white'} leading-tight line-clamp-2`}>{selected.title}</h3>
                  {selected.originalTitle !== selected.title && (
                    <p className="text-[11px] sm:text-xs text-zinc-400 truncate">Original: {selected.originalTitle}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-5 overflow-y-auto overscroll-contain">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleHype(selected)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 sm:py-1.5 rounded-xl text-xs font-bold border active:scale-[0.96] transition-all duration-200 ${
                    isHyped(selected)
                      ? 'bg-gradient-to-r from-orange-500 via-amber-500 to-rose-500 border-amber-300 text-zinc-950 shadow-md shadow-orange-500/25'
                      : isLight ? 'bg-orange-50 border-orange-300 text-orange-900 hover:bg-orange-100' : 'bg-orange-500/15 border-orange-400/35 text-orange-300 hover:bg-orange-500/25'
                  }`}
                >
                  <Flame className={`w-3.5 h-3.5 ${isHyped(selected) ? 'fill-zinc-950 text-zinc-950' : ''}`} />
                  {myHypeIds.includes(Number(selected?.id)) ? `Hypeada (${getHypeScore(selected)})` : getHypeScore(selected) > 0 ? `Hypear (${getHypeScore(selected)})` : 'Hypear'}
                </button>

                {isHyped(selected) && (
                  <button
                    type="button"
                    onClick={() => removeHype(selected)}
                    title="Quitar Hype"
                    className="inline-flex items-center gap-1 px-2.5 py-2 sm:py-1.5 rounded-xl text-[11px] font-medium bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 border border-white/10 transition"
                  >
                    Quitar Hype
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => toggleWatchlist(selected)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border active:scale-[0.98] transition-all duration-200 ${
                    isInWatchlist(selected)
                      ? 'bg-rose-600 border-rose-400/60 text-white shadow-xs'
                      : 'bg-zinc-800/90 border-white/10 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {isInWatchlist(selected) ? 'En Mi Lista' : 'Guardar'}
                </button>

                <button
                  type="button"
                  onClick={() => toggleWatched(selected?.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border active:scale-[0.98] transition-all duration-200 ${
                    isWatched(selected?.id)
                      ? 'bg-emerald-600 border-emerald-400/60 text-white shadow-xs'
                      : 'bg-zinc-800/90 border-white/10 text-zinc-200 hover:bg-zinc-700'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {isWatched(selected?.id) ? 'Ya vista' : 'Vista'}
                </button>

                <button
                  type="button"
                  onClick={() => handleCopyForTv(selected)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-medium ${isLight ? 'bg-stone-100 hover:bg-stone-200 text-stone-800 border-stone-300' : 'bg-zinc-800/90 hover:bg-zinc-700 text-zinc-200 border-white/10'} border active:scale-[0.98] transition-all duration-200`}
                >
                  {copiedTitle ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedTitle ? 'Copiado' : 'Copiar título'}
                </button>
                  <button
                    type="button"
                    onClick={() => handleShareMedia(selected)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border active:scale-[0.98] transition-all duration-200 ${isLight ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-700 shadow-xs' : 'bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border-rose-500/40'}`}
                  >
                    <span>{copiedShareLink ? 'Enlace copiado' : 'Compartir'}</span>
                  </button>

                {extraDetails?.trailerUrl && (
                      <a
                        href={extraDetails.trailerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border transition ${isLight ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/35'}`}
                      
                        onClick={() => trackEvent('trailer_click', { media_type: selected.mediaType === 'tv' ? 'tv' : 'movie', media_id: String(selected.id), title: String(selected.title || (selected as any).name || '') })}>
                        <span>Tráiler oficial</span>
                      </a>
                    )}
              </div>

              {selected.awards && selected.awards !== 'N/A' && (
                <div className={`px-3.5 py-2 rounded-xl ${isLight ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-amber-500/10 border-amber-500/25 text-amber-200'} border text-xs flex items-center gap-2`}>
                  <Award className={`w-4 h-4 ${isLight ? 'text-amber-700' : 'text-amber-400'} shrink-0`} />
                  <span>{formatBottomAwards(selected.awards)}</span>
                </div>
              )}

              {(selected?.mediaType === 'tv' || (extraDetails as any)?.series_status || (selected as any)?.series_status) && (
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const rawStatus = String((extraDetails as any)?.series_status || (selected as any)?.series_status || '').trim();
                    const tvType = String((extraDetails as any)?.tv_type || (selected as any)?.tv_type || '').trim();
                    const inProd = (extraDetails as any)?.in_production ?? (selected as any)?.in_production;
                    const isLimited = /miniser|limitad/i.test(rawStatus) || /miniser/i.test(tvType);
                    const isEnded = !isLimited && (/finaliz|conclu|ended|cancel|termin/i.test(rawStatus) || inProd === false);
                    const labelStatus = isLimited
                      ? 'Serie limitada'
                      : isEnded
                        ? 'Finalizada'
                        : 'Continúa';
                    return (
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${
                        (isEnded || isLimited)
                          ? (isLight ? 'bg-zinc-200 text-zinc-900 border-zinc-400' : 'bg-zinc-800 text-zinc-200 border-zinc-600')
                          : (isLight ? 'bg-emerald-100 text-emerald-950 border-emerald-400' : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40')
                      }`}>
                        Estado de la serie: {labelStatus}
                      </span>
                    );
                  })()}
                  {((extraDetails as any)?.number_of_seasons || (selected as any)?.number_of_seasons) && (
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                      isLight ? 'bg-sky-100 text-sky-950 border-sky-400' : 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                    }`}>
                      {Number((extraDetails as any)?.number_of_seasons || (selected as any)?.number_of_seasons)}{' '}
                      {Number((extraDetails as any)?.number_of_seasons || (selected as any)?.number_of_seasons) === 1 ? 'temporada' : 'temporadas'}
                    </span>
                  )}
                  {((extraDetails as any)?.current_season || (selected as any)?.current_season) && (
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                      isLight ? 'bg-amber-100 text-amber-950 border-amber-400' : 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                    }`}>
                      Temp. actual: T{Number((extraDetails as any)?.current_season || (selected as any)?.current_season)}
                    </span>
                  )}
                </div>
              )}
              <p className={`text-xs sm:text-sm ${isLight ? 'text-stone-700' : 'text-zinc-300'} leading-relaxed`}>{selected.overview}</p>

              {/* Ficha tecnica: Duracion, Clasificacion, Director y Reparto */}
              {loadingDetails ? (
                <div className="flex flex-wrap gap-2 animate-pulse">
                  <div className={`h-7 w-24 rounded-lg ${isLight ? 'bg-stone-200' : 'bg-zinc-800'}`} />
                  <div className={`h-7 w-28 rounded-lg ${isLight ? 'bg-stone-200' : 'bg-zinc-800'}`} />
                  <div className={`h-7 w-40 rounded-lg ${isLight ? 'bg-stone-200' : 'bg-zinc-800'}`} />
                </div>
              ) : (
                extraDetails && (extraDetails.runtime || extraDetails.certification || extraDetails.director || extraDetails.cast.length > 0) && (
                  <div className={`p-3.5 rounded-2xl ${isLight ? 'bg-stone-50 border-stone-200' : 'bg-zinc-950/60 border-white/10'} border space-y-2.5 text-xs`}>
                    <div className="flex flex-wrap items-center gap-2">
                      {extraDetails.certification && (
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${isLight ? 'bg-amber-100 border-amber-300 text-amber-900' : 'bg-amber-500/15 border-amber-400/35 text-amber-300'} border font-bold`}>
                          <ShieldAlert className="w-3.5 h-3.5" /> Clasif. {extraDetails.certification}
                        </span>
                      )}
                      {extraDetails.runtime && (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-stone-200 text-stone-800' : `${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-zinc-900 border-white/10'} text-zinc-200`} border font-medium`}>
                          <Clock className="w-3.5 h-3.5 text-sky-400" /> {extraDetails.runtime}
                        </span>
                      )}
                      {extraDetails.director && (
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg ${isLight ? 'bg-white border-stone-200 text-stone-800' : `${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-zinc-900 border-white/10'} text-zinc-200`} border`}>
                          <Clapperboard className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                          <span>
                            <strong className={`${isLight ? 'text-stone-500' : 'text-zinc-400'} font-medium`}>
                              {selected.mediaType === 'tv' ? 'Creador:' : 'Dirección:'}
                            </strong>{' '}
                            {extraDetails.director}
                          </span>
                        </span>
                      )}
                    </div>

                    {extraDetails.genres && extraDetails.genres.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {extraDetails.genres.map((gName) => (
                          <span
                            key={gName}
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${isLight ? 'bg-stone-200/80 text-stone-800 border-stone-300/70' : 'bg-white/10 text-zinc-200 border-white/10'} border`}
                          >
                            {gName}
                          </span>
                        ))}
                      </div>
                    )}

                    {extraDetails.cast.length > 0 && (
                      <p className={`text-[11px] ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
                        <strong className={`${isLight ? 'text-stone-800' : 'text-zinc-300'} font-medium`}>Reparto principal:</strong>{' '}
                        {extraDetails.cast.join(' · ')}
                      </p>
                    )}

                    {extraDetails.trivia && extraDetails.trivia.length > 0 && (
                      <div className={`pt-1.5 border-t ${isLight ? 'border-stone-200' : 'border-white/10'} space-y-1`}>
                        <p className={`text-[11px] font-semibold ${isLight ? 'text-stone-800' : 'text-zinc-200'}`}>💡 Curiosidades y datos</p>
                        <ul className={`list-disc list-inside space-y-0.5 text-[11px] ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
                          {extraDetails.trivia.map((fact, idx) => (
                            <li key={idx}>{fact}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {selected.mediaType === 'movie' && (
                      <div className={`pt-2 border-t ${isLight ? 'border-stone-200' : 'border-white/10'} flex flex-wrap items-center justify-between gap-2`}>
                        {extraDetails.youtubeFree ? (
                          <a
                            href={extraDetails.youtubeFree.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold shadow-sm transition"
                          
                            onClick={() => trackEvent('youtube_click', { media_type: selected.mediaType === 'tv' ? 'tv' : 'movie', media_id: String(selected.id), title: String(selected.title || (selected as any).name || '') })}>
                            <span>▶ Ver completa en YouTube</span>
                            <span className="text-[10px] opacity-90">({extraDetails.youtubeFree.channelTitle})</span>
                          </a>
                        ) : extraDetails?.trailerUrl ? (
                          <a
                            href={extraDetails.trailerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 rounded-xl text-xs font-semibold border transition ${isLight ? 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300' : 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-500/35'}`}
                          
                            onClick={() => trackEvent('trailer_click', { media_type: selected.mediaType === 'tv' ? 'tv' : 'movie', media_id: String(selected.id), title: String(selected.title || (selected as any).name || '') })}>
                            <span>Tráiler oficial</span>
                          </a>
                        ) : null}
                      </div>
                    )}
                  </div>
                )
              )}

              <div className={`p-3.5 sm:p-4 rounded-2xl ${isLight ? 'bg-stone-50 border-stone-200' : 'bg-zinc-950/70 border-white/10'} border space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <h4 className={`text-[11px] sm:text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>{region === 'MX' ? 'Dónde ver en México' : 'Dónde ver'}</h4>
                  <a
                    href={selected.rtSearchUrl}
                    target="_blank"
                    rel="noreferrer"
                    className={`text-xs ${isLight ? 'text-rose-700' : 'text-rose-400'} hover:underline flex items-center gap-1 shrink-0`}
                  >
                    Rotten Tomatoes <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <div className={`p-2.5 sm:p-3 rounded-xl ${isLight ? 'bg-white border-stone-200' : 'bg-zinc-900 border-white/5'} border`}>
                    <span className={`${isLight ? 'text-emerald-800' : 'text-emerald-400'} font-semibold block mb-0.5`}>Gratis / Anuncios</span>
                    <span className={`${isLight ? 'text-stone-700' : 'text-zinc-300'}`}>
                      {(selected.providers?.free || []).length ? (selected.providers?.free || []).join(', ') : 'No disponible'}
                    </span>
                  </div>
                  <div className={`p-2.5 sm:p-3 rounded-xl ${isLight ? 'bg-white border-stone-200' : 'bg-zinc-900 border-white/5'} border`}>
                    <span className={`${isLight ? 'text-sky-800' : 'text-sky-400'} font-semibold block mb-0.5`}>Con Suscripción</span>
                    <span className={`${isLight ? 'text-stone-700' : 'text-zinc-300'}`}>
                      {(selected.providers?.flatrate || []).length ? (selected.providers?.flatrate || []).join(', ') : 'No disponible'}
                    </span>
                  </div>
                  <div className={`p-2.5 sm:p-3 rounded-xl ${isLight ? 'bg-white border-stone-200' : 'bg-zinc-900 border-white/5'} border`}>
                    <span className={`${isLight ? 'text-amber-900' : 'text-amber-400'} font-semibold block mb-0.5`}>Renta / Compra</span>
                    <span className={`${isLight ? 'text-stone-700' : 'text-zinc-300'}`}>
                      {(selected.providers?.rent || []).length ? (selected.providers?.rent || []).join(', ') : 'No disponible'}
                    </span>
                  </div>
                </div>

                {(() => {
                  const actions = resolvedAffiliateActions;
                  if (!actions.length) return null;
                  return (
                    <div className="pt-2 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        {actions.map((act) => (
                          <a
                            key={act.platform}
                            href={act.url} onClick={() => trackAffiliateClick({ platform: act?.platform || 'affiliate', title: selected?.title || null, mediaId: selected?.id ?? null, mediaType: selected?.mediaType === 'tv' || selected?.mediaType === 'movie' ? selected.mediaType : null, placement: 'modal' })}
                            target="_blank"
                            rel="nofollow sponsored noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 px-3.5 py-2 text-xs font-semibold active:scale-[0.98] transition-all duration-200"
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

              <div className={`p-3.5 sm:p-4 rounded-2xl ${isLight ? 'bg-stone-50 border-stone-200' : 'bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border-indigo-500/20'} border space-y-3`}>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-xs font-semibold ${isLight ? 'text-stone-800' : 'text-indigo-300'} flex items-center gap-1.5`}>
                    <MessageSquareQuote className="w-4 h-4" /> Comunidad (Español)
                  </span>
                  {social && (
                    <a
                      href={social.permalink}
                      target="_blank"
                      rel="noreferrer"
                      className={`text-[11px] ${isLight ? 'text-rose-700' : 'text-indigo-300'} hover:underline truncate`}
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
                    
                  {/* Reseñas y comentarios de la comunidad */}
                  <div className={`pt-4 border-t ${isLight ? 'border-stone-200' : 'border-white/10'} space-y-3`}>
                    <div className="flex items-center justify-between">
                      <h4 className={`text-sm font-bold ${isLight ? 'text-stone-900' : 'text-white'}`}>
                        Reseñas de la comunidad ({reviews.length})
                      </h4>
                    </div>

                    {authUser ? (
                      <form onSubmit={handleSubmitReview} className="space-y-2">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((starVal) => {
                            const isFull = newReviewRating >= starVal;
                            const isHalf = !isFull && newReviewRating >= starVal - 0.5;
                            const clipId = `cs-star-${starVal}`;
                            const handleStarClick = () => {
                              setNewReviewRating((prev) => (prev === starVal ? Math.max(0.5, starVal - 0.5) : starVal));
                            };
                            return (
                              <button
                                key={starVal}
                                type="button"
                                onClick={handleStarClick}
                                aria-label={`Calificar ${starVal} estrellas`}
                                title={newReviewRating === starVal ? `Click para ${(starVal - 0.5).toFixed(1)}/5` : `${starVal}/5`}
                                className="relative inline-flex h-6 w-6 cursor-pointer select-none items-center justify-center bg-transparent"
                              >
                                <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
                                  <defs>
                                    <clipPath id={clipId}>
                                      <rect x="0" y="0" width="12" height="24" />
                                    </clipPath>
                                  </defs>
                                  <path
                                    d="M12 2.2l2.95 6.08 6.7.95-4.87 4.7 1.17 6.67L12 17.44l-5.95 3.16 1.17-6.67-4.87-4.7 6.7-.95L12 2.2z"
                                    className={isLight ? 'fill-stone-300' : 'fill-zinc-700'}
                                  />
                                  {isFull && (
                                    <path
                                      d="M12 2.2l2.95 6.08 6.7.95-4.87 4.7 1.17 6.67L12 17.44l-5.95 3.16 1.17-6.67-4.87-4.7 6.7-.95L12 2.2z"
                                      className="fill-amber-400"
                                    />
                                  )}
                                  {isHalf && (
                                    <path
                                      d="M12 2.2l2.95 6.08 6.7.95-4.87 4.7 1.17 6.67L12 17.44l-5.95 3.16 1.17-6.67-4.87-4.7 6.7-.95L12 2.2z"
                                      clipPath={`url(#${clipId})`}
                                      className="fill-amber-400"
                                    />
                                  )}
                                </svg>
                              </button>
                            );
                          })}
                          <span className={`ml-1.5 text-[11px] font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                            {Number(newReviewRating).toFixed(1)}/5
                          </span>
                        </div>
                        <textarea
                          value={newReviewText}
                          onChange={(e) => setNewReviewText(e.target.value)}
                          placeholder="Escribe tu opinión o recomendación sobre este título..."
                          rows={2}
                          maxLength={500}
                          className={`w-full rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-rose-500/40 ${
                            isLight
                              ? 'bg-white border-stone-300 text-stone-900 placeholder:text-stone-400'
                              : 'bg-zinc-900/80 border-white/15 text-white placeholder:text-zinc-500'
                          }`}
                        />
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={submittingReview}
                            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white transition"
                          >
                            {submittingReview ? 'Publicando...' : 'Publicar reseña'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setAuthModalOpen(true)}
                        className={`w-full py-2 px-3 rounded-xl border text-xs font-medium text-center transition ${
                          isLight
                            ? 'bg-stone-100 hover:bg-stone-200 border-stone-300 text-stone-700'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-zinc-300'
                        }`}
                      >
                        Inicia sesión para dejar tu reseña o comentario
                      </button>
                    )}

                    {reviewsLoading ? (
                      <p className={`text-xs ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>Cargando reseñas...</p>
                    ) : reviews.length === 0 ? (
                      <p className={`text-xs italic ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                        Aún no hay reseñas para este título. ¡Sé el primero en comentar!
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                        {reviews.map((rev) => {
                          const av = getCinemaAvatar(rev.author_avatar_id || undefined);
                          const canDelete = authUser && (authUser.id === rev.user_id || isAdmin);
                          return (
                            <div
                              key={rev.id}
                              className={`rounded-xl border p-3 space-y-1.5 ${
                                isLight ? 'bg-stone-50 border-stone-200' : 'bg-white/5 border-white/10'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {av && <span className="text-sm leading-none">{av.emoji}</span>}
                                  <span className={`text-xs font-semibold truncate ${isLight ? 'text-stone-900' : 'text-white'}`}>
                                    {rev.author_name}
                                  </span>
                                  {rev.rating && (
                                    <span className="text-[11px] font-bold text-amber-500 ml-1">
                                      {renderHalfStars(Number(rev.rating), isLight)} <span className="text-[10px] text-amber-500/90 ml-0.5">{Number(rev.rating).toFixed(1)}</span>
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className={`text-[10px] ${isLight ? 'text-stone-400' : 'text-zinc-500'}`}>
                                    {new Date(rev.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' })}
                                  </span>
                                  {canDelete && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteReview(rev.id)}
                                      className="text-[10px] font-semibold text-red-500 hover:underline"
                                    >
                                      Eliminar
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className={`text-xs leading-relaxed whitespace-pre-wrap ${isLight ? 'text-stone-700' : 'text-zinc-200'}`}>
                                {rev.comment}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                    {socialHighlights.length > 0 ? (
                      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                        {socialHighlights.map((itemRev: any, idx: number) => (
                          <a
                            key={`${itemRev.source}-${idx}`}
                            href={itemRev.permalink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`block p-3 rounded-lg ${isLight ? 'bg-white border-stone-200 hover:border-rose-300' : 'bg-zinc-900/90 border-zinc-800 hover:border-rose-500/50'} border transition group`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                              <span className="font-semibold text-rose-400 flex items-center gap-1.5">
                                {itemRev.source}
                                {itemRev.translated && (
                                  <span className={`text-[10px] font-normal px-1.5 py-0.2 rounded ${isLight ? 'bg-stone-100 text-stone-700 border-stone-200' : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30'} border`}>
                                    Traducido
                                  </span>
                                )}
                              </span>
                              <span className={`${isLight ? 'text-stone-500' : 'text-zinc-500'} truncate`}>{itemRev.author} · ▲ {itemRev.upvotes}</span>
                            </div>
                            <p className={`text-xs ${isLight ? 'text-stone-800 group-hover:text-stone-950' : 'text-zinc-200 group-hover:text-white'} leading-relaxed line-clamp-4`}>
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

                  </div>
                )}
              </div>

              <div className={`p-3.5 sm:p-4 rounded-2xl ${isLight ? 'bg-stone-50 border-stone-200' : 'bg-zinc-950/70 border-white/10'} border space-y-3`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className={`text-[11px] sm:text-xs font-semibold uppercase tracking-wider ${isLight ? 'text-stone-600' : 'text-zinc-400'} flex items-center gap-1.5`}>
                    <Subtitles className="w-4 h-4 text-rose-500" /> Subtítulos (Subdivx)
                  </h4>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(['ALL', '1080P', 'WEB-DL', 'BLURAY'] as const).map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSubFilter(tag)}
                        className={`px-2 py-1 rounded text-[10px] font-semibold border transition ${
                          subFilter === tag
                            ? 'bg-rose-600 border-rose-500 text-white'
                            : isLight ? 'bg-stone-100 border-stone-200 text-stone-700 hover:bg-stone-200 hover:text-stone-950' : 'bg-zinc-900 border-white/10 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {tag === 'ALL' ? 'Todos' : tag}
                      </button>
                    ))}
                    <a
                      onClick={() => trackEvent('subtitle_click', { media_type: selected.mediaType === 'tv' ? 'tv' : 'movie', media_id: String(selected.id), title: String(selected.title || (selected as any).name || '') })}
                      href={subSearchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`text-xs ${isLight ? 'text-rose-700' : 'text-rose-400'} hover:underline flex items-center gap-1 ml-1`}
                    >
                      Subdivx <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                {loadingSubs ? (
                  <p className="text-xs text-zinc-400">Consultando Subdivx...</p>
                ) : filteredSubs.length > 0 ? (
                  <div className="space-y-2">
                    {filteredSubs.map((s) => (
                      <a
                        key={s?.id}
                        href={s.url}
                        target="_blank"
                        rel="noreferrer"
                        className={`block p-3 rounded-xl ${isLight ? 'bg-white hover:bg-stone-100 border-stone-200' : 'bg-zinc-900 hover:bg-zinc-800 border-white/5'} border transition`}
                      >
                        <div className={`flex items-center justify-between gap-2 text-xs font-medium ${isLight ? 'text-stone-900' : 'text-white'}`}>
                          <span className="line-clamp-1">{s.title}</span>
                          <span className={`${isLight ? 'text-emerald-800' : 'text-emerald-400'} text-[11px] shrink-0`}>↓ {s.downloads}</span>
                        </div>
                        <p className="text-[11px] text-zinc-400 line-clamp-2 mt-1">{s.description}</p>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400">
                    {subs.length > 0
                      ? 'Sin coincidencias con ese filtro de calidad; selecciona «Todos» o abre Subdivx.'
                      : <>Haz clic en «Subdivx» para ver los archivos `.srt` de <strong className={isLight ? 'text-stone-900' : 'text-zinc-200'}>{selected.originalTitle}</strong>.</>}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {authModalOpen && (


        <Suspense fallback={null}>


          <AuthModal isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        isLight={isLight}
      />


        </Suspense>


      )}
          {authUser && roleChecked && isAdmin && (
            <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigateEditorial(isEditorRoute ? '/' : '/admin/editor')}
                className="rounded-full border border-white/15 bg-zinc-900/90 px-3.5 py-2 text-xs font-semibold text-zinc-100 shadow-lg backdrop-blur hover:bg-zinc-800"
              >
                {isEditorRoute ? 'Catálogo' : 'Editor'}
              </button>
              <button
                type="button"
                onClick={() => setAdminPanelOpen(true)}
                title="Panel de Administración"
                className="rounded-full border border-white/15 bg-zinc-900/90 px-3.5 py-2 text-xs font-semibold text-zinc-100 shadow-lg backdrop-blur hover:bg-zinc-800"
              >
                Admin
              </button>
            </div>
          )}
          {adminPanelOpen && (

            <Suspense fallback={null}>

              <AdminPanel isOpen={adminPanelOpen}
            onClose={() => setAdminPanelOpen(false)}
            user={authUser}
            isLight={isLight}
          />

            </Suspense>

          )}
          {userPanelOpen && (

            <Suspense fallback={null}>

              <UserPanelModal isOpen={userPanelOpen}
        onClose={() => setUserPanelOpen(false)}
        user={authUser}
        isLight={isLight}
        watchlist={watchlist}
        watchedIds={watchedIds}
        catalogItems={items}
        lastSyncAt={lastSyncAt}
        onForceSync={runCloudSync}
        onRemoveWatchlist={(id) => {
          setWatchlist((prev: any[]) => prev.filter((item) => item?.id !== id));
          if (supabase && authUser) {
            supabase.from('watchlist').delete().eq('user_id', authUser.id).eq('media_id', id).then(() => {});
          }
        }}
        onRemoveWatchedItem={(id) => {
          setWatchedIds((prev: number[]) => prev.filter((itemId) => itemId !== id));
          if (supabase && authUser) {
            supabase.from('watched_items').delete().eq('user_id', authUser.id).eq('media_id', id).then(() => {});
          }
        }}
        onClearWatched={() => {
          setWatchedIds([]);
          if (supabase && authUser) {
            supabase.from('watched_items').delete().eq('user_id', authUser.id).then(() => {});
          }
        }}
        onSignOut={async () => {
          if (supabase) await supabase.auth.signOut();
        }}
        onProfileUpdated={(updatedUser) => setAuthUser(updatedUser)}
      
        onOpenMedia={(media) => {
          setUserPanelOpen(false);
          openDetails(media as any);
        }}
      />

            </Suspense>

          )}

      {isEditorialView && (
        <div className="fixed inset-0 z-30 overflow-y-auto bg-zinc-950">
          <Suspense fallback={<div className="p-8 text-center text-zinc-400">Cargando editorial…</div>}>
            {isEditorRoute ? (
              authUser && roleChecked && isAdmin ? (
                <EditorialEditor />
              ) : (
                <div className="max-w-xl mx-auto p-8 text-center space-y-3 text-zinc-200">
                  <p className="font-semibold">Acceso restringido al editor.</p>
                  <button
                    type="button"
                    onClick={() => navigateEditorial('/editorial')}
                    className="px-4 py-2 rounded bg-blue-600 text-sm"
                  >
                    Ir a Editorial
                  </button>
                </div>
              )
            ) : (
              <EditorialPage
                theme={theme}
                activeSlug={activeEditorialSlug}
                onSelectSlug={(slug) =>
                  navigateEditorial(slug ? `/editorial/${encodeURIComponent(slug)}` : '/editorial')
                }
                onOpenEditor={
                  authUser && roleChecked && isAdmin
                    ? () => navigateEditorial('/admin/editor')
                    : undefined
                }
              />
            )}
          </Suspense>
        </div>
      )}
</div>
  );
}





export default App;
