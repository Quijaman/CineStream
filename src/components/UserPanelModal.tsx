import React, {useState, useEffect, useRef} from 'react';
import { X,
  Bookmark,
  CheckCircle2,
  LogOut,
  Mail,
  User as UserIcon,
  Trash2,
  Sparkles,
  Check,
  Loader2,
  KeyRound,
  RefreshCw,
  Film,
  Tv,  Eye, EyeOff } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export interface PanelMediaItem {
  id: number | string;
  title?: string;
  name?: string;
  mediaType?: string;
  poster?: string | null;
  posterPath?: string | null;
  releaseDate?: string;
  year?: number | string;
}

export interface CinemaAvatar {
  id: string;
  label: string;
  emoji: string;
  bg: string;

}

export const CINEMA_AVATARS: CinemaAvatar[] = [
  { id: 'clapper', label: 'Claqueta', emoji: '🎬', bg: 'from-rose-600 to-orange-500' },
  { id: 'popcorn', label: 'Palomitas', emoji: '🍿', bg: 'from-amber-400 to-rose-500' },
  { id: 'camera', label: 'Cámara', emoji: '🎥', bg: 'from-sky-500 to-indigo-600' },
  { id: 'reel', label: 'Rollo 35mm', emoji: '🎞️', bg: 'from-zinc-700 to-slate-900' },
  { id: 'masks', label: 'Drama', emoji: '🎭', bg: 'from-purple-600 to-fuchsia-600' },
  { id: 'ticket', label: 'Boleto VIP', emoji: '🎟️', bg: 'from-emerald-500 to-teal-600' },
  { id: 'oscar', label: 'Premio', emoji: '🏆', bg: 'from-yellow-400 to-amber-600' },
  { id: 'scifi', label: 'Sci-Fi', emoji: '🛸', bg: 'from-cyan-500 to-blue-700' },
  { id: 'horror', label: 'Terror', emoji: '👻', bg: 'from-violet-700 to-zinc-900' },
  { id: 'glasses', label: '3D / Culto', emoji: '🕶️', bg: 'from-pink-600 to-rose-700' },
];

export function getCinemaAvatar(avatarId?: string | null): CinemaAvatar | null {
  if (!avatarId) return null;
  return CINEMA_AVATARS.find((a) => a.id === avatarId) || null;
}

function getPosterUrl(item?: PanelMediaItem | null): string | null {
  if (!item) return null;
  if (item.poster) return item.poster;
  if (item.posterPath) {
    return item.posterPath.startsWith('http')
      ? item.posterPath
      : `https://image.tmdb.org/t/p/w185${item.posterPath}`;
  }
  return null;
}

interface UserPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isLight: boolean;
  watchlist: PanelMediaItem[];
  watchedIds: number[];
  watchedMediaTypes?: Record<number, 'movie' | 'tv'>;
  catalogItems?: PanelMediaItem[];
  lastSyncAt?: string | null;
  onForceSync?: () => Promise<void> | void;
  onRemoveWatchlist: (id: number | string) => void;
  onRemoveWatchedItem?: (id: number) => void;
  onClearWatched: () => void;
  onSignOut: () => Promise<void> | void;
  onProfileUpdated?: (updatedUser: User) => void;
  onOpenMedia?: (media: {
    id: number | string;
    title?: string;
    name?: string;
    mediaType?: 'movie' | 'tv';
    poster?: string | null;
    posterPath?: string | null;
    year?: string;
  }) => void;
}
export const UserPanelModal: React.FC<UserPanelModalProps> = ({
  isOpen,
  onClose,
  user,
  isLight,
  watchlist,
  watchedIds,
  watchedMediaTypes,
  catalogItems = [],
  lastSyncAt = null,
  onForceSync,
  onRemoveWatchlist,
  onRemoveWatchedItem,
  onClearWatched,
  onSignOut,
  onProfileUpdated,
  onOpenMedia,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'watchlist' | 'watched'>('overview');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'movie' | 'tv'>('all');
  const [resolvedWatchedMeta, setResolvedWatchedMeta] = useState<Record<number, { title: string; year: string; isTv: boolean; posterUrl: string | null; seasonsCount?: number | null; currentSeason?: number | null; seriesStatus?: string | null; }>>(() => {
    try {
      const raw = localStorage.getItem('cinestream_resolved_watched_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const [resolvingTitles, setResolvingTitles] = useState(false);
  const resolvedWatchedRef = useRef(resolvedWatchedMeta);
  const mergedWatchedTypes = React.useMemo(() => {
    let fromStorage: Record<string, string> = {};
    try { fromStorage = JSON.parse(localStorage.getItem('cinestream_watched_types_v1') || '{}'); } catch {}
    const out: Record<number, 'movie' | 'tv'> = {};
    for (const [k, v] of Object.entries(fromStorage)) {
      if (v === 'tv' || v === 'movie') out[Number(k)] = v;
    }
    if (watchedMediaTypes) {
      for (const [k, v] of Object.entries(watchedMediaTypes)) {
        if (v === 'tv' || v === 'movie') out[Number(k)] = v;
      }
    }
    return out;
  }, [watchedMediaTypes, isOpen]);
  resolvedWatchedRef.current = resolvedWatchedMeta;
  useEffect(() => {
    if (!isOpen || !watchedIds || watchedIds.length === 0) return;
    const currentMeta = resolvedWatchedRef.current || {};
    const missingIds = watchedIds
      .filter((id) => {
        const existing = currentMeta[id];
        if (!existing || !existing.title || /^T.{1,4}tulo\s*(ID\s*)?#\d+/i.test(existing.title) || ((mergedWatchedTypes[id] === 'tv' || knownTvSet.has(id)) && !existing.isTv)) return true;
        return false;
      })
      .slice(0, 30);

    if (missingIds.length === 0) return;

    let cancelled = false;
    (async () => {
      try {
        setResolvingTitles(true);
        const updates: Record<number, { title: string; year: string; isTv: boolean; posterUrl: string | null }> = {};
        for (const id of missingIds) {
          if (cancelled) return;
          const inWatch = watchlist.some((w) => Number(w.id) === id);
          const inCatalog = catalogItems.find((c) => Number(c.id) === id);
          const preferredType: 'tv' | 'movie' = mergedWatchedTypes[id] === 'tv' || inCatalog?.mediaType === 'tv' ? 'tv' : 'movie';
          const typesToTry: Array<'tv' | 'movie'> = preferredType === 'tv' ? ['tv', 'movie'] : ['movie', 'tv'];

          for (const mType of typesToTry) {
            try {
              const res = await fetch(`/api/details?id=${encodeURIComponent(String(id))}&mediaType=${mType}`);
              if (!res.ok) continue;
              const d = await res.json();
              const title = d?.title || d?.name || d?.original_title || d?.original_name;
              if (title) {
                const dateStr = d?.release_date || d?.first_air_date || '';
                const year = dateStr ? String(dateStr).slice(0, 4) : '';
                const posterUrl = d?.poster_path ? `https://image.tmdb.org/t/p/w200${d.poster_path}` : null;
                updates[id] = { title, year, isTv: mType === 'tv', posterUrl };
                break;
              }
            } catch {
              // continuar con siguiente tipo
            }
          }
          if (!updates[id] && inWatch) {
            const w = watchlist.find((item) => Number(item.id) === id);
            if (w?.title) {
              updates[id] = {
                title: w.title,
                year: w.year ? String(w.year) : '',
                isTv: w.mediaType === 'tv',
                posterUrl: w.posterPath ? `https://image.tmdb.org/t/p/w185${w.posterPath}` : null,
              };
            }
          }
        }
        if (!cancelled && Object.keys(updates).length > 0) {
          setResolvedWatchedMeta((prev) => {
            const next = { ...prev, ...updates };
            try { localStorage.setItem('cinestream_resolved_watched_v1', JSON.stringify(next)); } catch {}
            return next;
          });
        }
      } finally {
        if (!cancelled) setResolvingTitles(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, watchedIds, watchlist, catalogItems, mergedWatchedTypes]);
  const [signingOut, setSigningOut] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);

  const currentName =
    (user?.user_metadata?.full_name as string | undefined)?.trim() ||
    user?.email?.split('@')[0] ||
    'Miembro';
  const currentAvatarId = (user?.user_metadata?.avatar_id as string | undefined) || '';

  const [nameInput, setNameInput] = useState(currentName);
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedAvatar, setSelectedAvatar] = useState(currentAvatarId);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarFeedback, setAvatarFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setNameInput(currentName);
    setSelectedAvatar(currentAvatarId);
    setNameFeedback(null);
    setAvatarFeedback(null);
    setNewPassword('');
    setConfirmNewPassword('');
    setPasswordFeedback(null);
  }, [currentName, currentAvatarId, isOpen]);

  if (!isOpen || !user) return null;

  const activeAvatar = getCinemaAvatar(selectedAvatar || currentAvatarId);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameFeedback(null);

    const trimmed = nameInput.trim();
    if (!trimmed) {
      setNameFeedback({ type: 'err', text: 'Escribe un nombre de usuario válido.' });
      return;
    }
    if (trimmed.length > 40) {
      setNameFeedback({ type: 'err', text: 'El nombre no puede superar los 40 caracteres.' });
      return;
    }
    if (!supabase) {
      setNameFeedback({ type: 'err', text: 'Supabase no está disponible en este entorno.' });
      return;
    }

    setSavingName(true);
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: { full_name: trimmed },
      });
      if (error) {
        setNameFeedback({ type: 'err', text: error.message || 'No se pudo actualizar el nombre.' });
      } else {
        if (data.user && onProfileUpdated) {
          onProfileUpdated(data.user);
        }
        setNameFeedback({ type: 'ok', text: 'Nombre de usuario actualizado.' });
      }
    } catch {
      setNameFeedback({ type: 'err', text: 'Error al guardar el nuevo nombre.' });
    } finally {
      setSavingName(false);
    }
  };

  const handleSelectAvatar = async (avatarId: string) => {
    setSelectedAvatar(avatarId);
    setAvatarFeedback(null);

    if (!supabase) {
      setAvatarFeedback({ type: 'err', text: 'Supabase no está disponible en este entorno.' });
      return;
    }

    setSavingAvatar(true);
    try {
      const { data, error } = await supabase.auth.updateUser({
        data: { avatar_id: avatarId },
      });
      if (error) {
        setAvatarFeedback({ type: 'err', text: error.message || 'No se pudo guardar el avatar.' });
      } else {
        if (data.user && onProfileUpdated) {
          onProfileUpdated(data.user);
        }
        setAvatarFeedback({ type: 'ok', text: 'Avatar actualizado.' });
      }
    } catch {
      setAvatarFeedback({ type: 'err', text: 'Error al actualizar el avatar.' });
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (newPassword.length < 6) {
      setPasswordFeedback({ type: 'err', text: 'La nueva contraseña debe tener al menos 6 caracteres.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({ type: 'err', text: 'Las contraseñas no coinciden.' });
      return;
    }
    if (!supabase) {
      setPasswordFeedback({ type: 'err', text: 'Supabase no está disponible en este entorno.' });
      return;
    }

    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setPasswordFeedback({ type: 'err', text: error.message || 'No se pudo cambiar la contraseña.' });
      } else {
        setNewPassword('');
        setConfirmNewPassword('');
        setPasswordFeedback({ type: 'ok', text: 'Contraseña actualizada correctamente.' });
      }
    } catch {
      setPasswordFeedback({ type: 'err', text: 'Error al actualizar la contraseña.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleForceSyncClick = async () => {
    if (!onForceSync) return;
    setSyncingNow(true);
    try {
      await onForceSync();
    } finally {
      setSyncingNow(false);
    }
  };

  const handleSignOutClick = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
      onClose();
    } finally {
      setSigningOut(false);
    }
  };
const knownTvSet = new Set<number>([
    ...(() => { try { const raw = localStorage.getItem('cinestream_known_tv_ids_v1'); const arr: unknown = raw ? JSON.parse(raw) : []; return Array.isArray(arr) ? arr.map((n: unknown) => Number(n)).filter(Number.isFinite) : []; } catch { return []; } })(),
    ...(watchlist || []).filter((w) => w?.mediaType === 'tv').map((w) => Number(w.id)).filter(Number.isFinite),
    ...(catalogItems || []).filter((c) => c?.mediaType === 'tv').map((c) => Number(c.id)).filter(Number.isFinite),
  ]);
  const isKnownTvId = (id: number) => mergedWatchedTypes[id] === 'tv' || knownTvSet.has(id) || Boolean(resolvedWatchedMeta[id]?.isTv) || Boolean(resolvedWatchedRef.current?.[id]?.isTv);

  const findMediaInfo = (id: number): { title: string; subtitle: string; isTv: boolean; posterUrl: string | null } => {
    const fromWatchlist = watchlist.find((w) => Number(w.id) === id);
    const fromCatalog = catalogItems.find((c) => Number(c.id) === id);
    const match = fromWatchlist || fromCatalog;
    if (match) {
      const cached = resolvedWatchedMeta[id];
      const isTv = mergedWatchedTypes[id] === 'tv' || Boolean(cached?.isTv) || (match.mediaType === 'tv' && mergedWatchedTypes[id] !== 'movie');
      const yr = match.year || (match.releaseDate ? String(match.releaseDate).slice(0, 4) : '');
      return {
        title: match.title || match.name || `Título #${id}`,
        subtitle: `${isTv ? 'Serie' : 'Película'}${yr ? ` · ${yr}` : ''}`,
        isTv,
        posterUrl: getPosterUrl(match),
      };
    }
    const resolved = resolvedWatchedMeta[id];
    if (resolved) {
      return {
        title: resolved.title,
        subtitle: (() => {
          const base = `${resolved.isTv ? 'Serie' : 'Película'}${resolved.year ? ` · ${resolved.year}` : ''}`;
          if (!resolved.isTv) return base;
          const parts: string[] = [base];
          if (resolved.seasonsCount && resolved.seasonsCount > 0) {
            parts.push(`${resolved.seasonsCount} ${resolved.seasonsCount === 1 ? 'temporada' : 'temporadas'}`);
          }
          if (resolved.currentSeason && resolved.currentSeason > 0) {
            parts.push(`Temp. actual: T${resolved.currentSeason}`);
          }
          return parts.join(' · ');
        })(),
        isTv: resolved.isTv,
        posterUrl: resolved.posterUrl,
      };
    }
    return {
      title: `Título ID #${id}`,
      subtitle: 'Marcado como visto',
      isTv: false,
      posterUrl: null,
    };

  };

  const surfaceCls = isLight
    ? 'bg-white text-zinc-900 border-stone-200'
    : 'bg-zinc-950 text-zinc-100 border-white/10';

  const cardSubtleCls = isLight
    ? 'bg-stone-50 border-stone-200'
    : 'bg-zinc-900/70 border-white/10';

  const inputCls = isLight
    ? 'bg-white border-stone-300 text-zinc-900 focus:border-rose-500'
    : 'bg-zinc-950 border-white/15 text-zinc-100 focus:border-rose-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className={`relative w-full max-w-xl rounded-2xl border p-6 shadow-2xl transition-colors ${surfaceCls}`}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de usuario"
          className={`absolute right-4 top-4 rounded-full p-1.5 transition ${
            isLight ? 'text-zinc-500 hover:bg-stone-100 hover:text-zinc-800' : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
          }`}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-current/10 pr-8">
          <div className="flex items-center gap-3">
            {activeAvatar ? (
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br ${activeAvatar.bg} text-2xl shadow-md ring-2 ring-white/20`}
                title={activeAvatar.label}
              >
                {activeAvatar.emoji}
              </div>
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-rose-600/15 text-rose-500 font-bold text-lg">
                {currentName.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h2 className="text-lg font-bold leading-tight">{currentName}</h2>
              <p className={`flex items-center gap-1.5 text-xs ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
                <Mail className="h-3.5 w-3.5" />
                <span>{user.email}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={handleSignOutClick}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              isLight
                ? 'border-stone-300 bg-white text-zinc-700 hover:bg-stone-100'
                : 'border-white/10 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{signingOut ? 'Saliendo...' : 'Cerrar sesión'}</span>
          </button>
        </div>

        <div className={`mt-4 flex gap-1.5 rounded-xl p-1 text-xs font-semibold ${isLight ? 'bg-stone-100' : 'bg-zinc-900'}`}>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex-1 rounded-lg py-2 transition ${
              activeTab === 'overview' ? 'bg-rose-600 text-white' : isLight ? 'text-zinc-600' : 'text-zinc-400'
            }`}
          >
            Resumen y cuenta
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('watchlist')}
            className={`flex-1 rounded-lg py-2 transition ${
              activeTab === 'watchlist' ? 'bg-rose-600 text-white' : isLight ? 'text-zinc-600' : 'text-zinc-400'
            }`}
          >
            Mi Lista ({watchlist.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('watched')}
            className={`flex-1 rounded-lg py-2 transition ${
              activeTab === 'watched' ? 'bg-rose-600 text-white' : isLight ? 'text-zinc-600' : 'text-zinc-400'
            }`}
          >
            Vistos ({watchedIds.length})
          </button>
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto pr-1 space-y-3">
          {activeTab === 'overview' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className={`rounded-xl border p-3.5 ${cardSubtleCls}`}>
                  <div className="flex items-center gap-2 text-xs text-rose-500 font-semibold">
                    <Bookmark className="h-4 w-4" />
                    <span>En Mi Lista</span>
                  </div>
                  <p className="mt-1.5 text-2xl font-bold">{watchlist.length}</p>
                  <p className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    Títulos guardados para ver
                  </p>
                </div>

                <div className={`rounded-xl border p-3.5 ${cardSubtleCls}`}>
                  <div className="flex items-center gap-2 text-xs text-emerald-500 font-semibold">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Marcados como vistos</span>
                  </div>
                  <p className="mt-1.5 text-2xl font-bold">{watchedIds.length}</p>
                  <p className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    Historial sincronizado
                  </p>
                </div>
              </div>

              <div className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${cardSubtleCls}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold flex items-center gap-1.5">
                    <span>Avatar cinéfilo</span>
                  </span>
                  {savingAvatar && <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />}
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
                  {CINEMA_AVATARS.map((av) => {
                    const isActive = (selectedAvatar || currentAvatarId) === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        disabled={savingAvatar}
                        onClick={() => handleSelectAvatar(av.id)}
                        title={av.label}
                        className={`flex aspect-square items-center justify-center rounded-full bg-gradient-to-br ${av.bg} text-lg transition transform hover:scale-105 ${
                          isActive ? 'ring-2 ring-rose-500 ring-offset-2 ring-offset-zinc-950 scale-105' : 'opacity-85 hover:opacity-100'
                        }`}
                      >
                        {av.emoji}
                      </button>
                    );
                  })}
                </div>
                {avatarFeedback && (
                  <p className={`text-[11px] font-medium ${avatarFeedback.type === 'ok' ? 'text-emerald-500' : 'text-red-500'}`}>
                    {avatarFeedback.text}
                  </p>
                )}
              </div>

              <div className={`rounded-xl border p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 ${cardSubtleCls}`}>
                <div className="space-y-0.5">
                  <p className="font-semibold flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    <span>Sincronización en la nube</span>
                  </p>
                  <p className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    {lastSyncAt ? `Última sincronización: ${lastSyncAt}` : 'Sincronización activa al iniciar sesión'}
                  </p>
                </div>
                {onForceSync && (
                  <button
                    type="button"
                    disabled={syncingNow}
                    onClick={handleForceSyncClick}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      isLight
                        ? 'bg-white border-stone-300 text-zinc-800 hover:bg-stone-100'
                        : 'bg-zinc-950 border-white/15 text-zinc-100 hover:bg-zinc-800'
                    }`}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                    <span>{syncingNow ? 'Sincronizando...' : 'Sincronizar ahora'}</span>
                  </button>
                )}
              </div>

              <form onSubmit={handleSaveName} className={`rounded-xl border p-3.5 text-xs space-y-2 ${cardSubtleCls}`}>
                <label className="flex items-center gap-1.5 font-semibold">
                  <UserIcon className="h-3.5 w-3.5 text-rose-500" />
                  <span>Nombre de usuario</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="Tu nombre de usuario"
                    maxLength={40}
                    className={`flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none transition ${inputCls}`}
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition shrink-0"
                  >
                    {savingName ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    <span>Guardar</span>
                  </button>
                </div>
                {nameFeedback && (
                  <p className={`text-[11px] font-medium ${nameFeedback.type === 'ok' ? 'text-emerald-500' : 'text-red-500'}`}>
                    {nameFeedback.text}
                  </p>
                )}
              </form>

              <form onSubmit={handleChangePassword} className={`rounded-xl border p-3.5 text-xs space-y-2.5 ${cardSubtleCls}`}>
                <label className="flex items-center gap-1.5 font-semibold">
                  <KeyRound className="h-3.5 w-3.5 text-rose-500" />
                  <span>Cambiar contraseña</span>
                </label>
                <div className="flex justify-end mb-1">
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-200 transition"
                  >
                    {showNewPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showNewPassword ? 'Ocultar contrase\u00f1as' : 'Ver contrase\u00f1as'}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Nueva contraseña (mín. 6)"
                    autoComplete="new-password"
                    className={`rounded-xl border px-3 py-1.5 text-xs outline-none transition ${inputCls}`}
                  />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirmar contraseña"
                    autoComplete="new-password"
                    className={`rounded-xl border px-3 py-1.5 text-xs outline-none transition ${inputCls}`}
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                    Correo: {user.email}
                  </span>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition shrink-0"
                  >
                    {savingPassword && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>Actualizar contraseña</span>
                  </button>
                </div>
                {passwordFeedback && (
                  <p className={`text-[11px] font-medium ${passwordFeedback.type === 'ok' ? 'text-emerald-500' : 'text-red-500'}`}>
                    {passwordFeedback.text}
                  </p>
                )}
              </form>
            </>
          )}

          {activeTab === 'watchlist' && (
            <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <button
                    type="button"
                    onClick={() => setMediaFilter('all')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${mediaFilter === 'all' ? 'bg-rose-600 text-white' : isLight ? 'bg-stone-200/80 text-stone-700 hover:bg-stone-300' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaFilter('movie')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${mediaFilter === 'movie' ? 'bg-amber-600 text-white' : isLight ? 'bg-stone-200/80 text-stone-700 hover:bg-stone-300' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    Películas
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaFilter('tv')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${mediaFilter === 'tv' ? 'bg-sky-600 text-white' : isLight ? 'bg-stone-200/80 text-stone-700 hover:bg-stone-300' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    Series
                  </button>
                </div>
              {watchlist.length === 0 ? (
                <p className={`py-8 text-center text-xs ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  Aún no tienes títulos en tu lista.
                </p>
              ) : (
                watchlist.map((item) => {
                  const label = item.title || item.name || `Título #${item.id}`;
                  const isTv = item.mediaType === 'tv';
                  const posterUrl = getPosterUrl(item);
                  return (
                    <div
                      key={String(item.id)}
                      className={`flex items-center justify-between gap-2.5 rounded-xl border p-2 text-xs ${cardSubtleCls}`}
                    >
                      <div
                        onClick={() => {
                          if (!onOpenMedia) return;
                          onClose();
                          onOpenMedia({
                            id: item.id,
                            title: item.title || item.name,
                            name: item.name || item.title,
                            mediaType: isTv ? 'tv' : 'movie',
                            poster: posterUrl,
                            posterPath: item.posterPath || null,
                            year: item.year !== undefined ? String(item.year) : undefined,
                          });
                        }}
                        className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85 transition"
                      >
                        {posterUrl ? (
                          <img
                            src={posterUrl}
                            alt={label}
                            className="h-14 w-10 rounded-lg object-cover shrink-0 bg-zinc-800"
                          />
                        ) : (
                          <div className="flex h-14 w-10 items-center justify-center rounded-lg bg-zinc-800/70 shrink-0">
                            {isTv ? (
                              <Tv className="h-4 w-4 text-sky-400" />
                            ) : (
                              <Film className="h-4 w-4 text-rose-400" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-semibold truncate">{label}</p>
                          <p className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                            {isTv ? 'Serie' : 'Película'}{item.year ? ` · ${item.year}` : ''}{isTv && ((item as any).number_of_seasons || (item as any).seasons) ? ` · ${(item as any).number_of_seasons || (item as any).seasons} ${Number((item as any).number_of_seasons || (item as any).seasons) === 1 ? 'temporada' : 'temporadas'}` : ''}{isTv && ((item as any).current_season || (item as any).season_number) ? ` · Temp. actual: T${(item as any).current_season || (item as any).season_number}` : ''}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveWatchlist(item.id)}
                        title="Quitar de Mi Lista"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500 transition shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {activeTab === 'watched' && (
            <div className="space-y-2.5">
              {watchedIds.length === 0 ? (
                <p className={`py-8 text-center text-xs ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  No has marcado títulos como vistos todavía.
                </p>
              ) : (
                <>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={onClearWatched}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-red-500 hover:bg-red-500/10 transition"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Limpiar historial de vistos</span>
                    </button>
                  </div>
                  
                <div className="flex flex-wrap items-center gap-1.5 pb-1">
                  <button
                    type="button"
                    onClick={() => setMediaFilter('all')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${mediaFilter === 'all' ? 'bg-rose-600 text-white' : isLight ? 'bg-stone-200/80 text-stone-700 hover:bg-stone-300' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    Todas
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaFilter('movie')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${mediaFilter === 'movie' ? 'bg-amber-600 text-white' : isLight ? 'bg-stone-200/80 text-stone-700 hover:bg-stone-300' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    Películas
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaFilter('tv')}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${mediaFilter === 'tv' ? 'bg-sky-600 text-white' : isLight ? 'bg-stone-200/80 text-stone-700 hover:bg-stone-300' : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'}`}
                  >
                    Series
                  </button>
                </div>
                  <div className="space-y-2">
                    {watchedIds.filter((wid) => {
      const inf = findMediaInfo(wid);
      const numId = Number(wid); const tvFlag = inf.isTv || isKnownTvId(numId) || mergedWatchedTypes[numId] === 'tv' || knownTvSet.has(numId);
      if (mediaFilter === 'tv') return tvFlag;
      if (mediaFilter === 'movie') return !tvFlag;
      return true;
    }).map((id) => {
                      const info = findMediaInfo(id);
                      return (
                        <div
                          key={id}
                          className={`flex items-center justify-between gap-2.5 rounded-xl border p-2 text-xs ${cardSubtleCls}`}
                        >
                          <div
                            onClick={() => {
                              if (!onOpenMedia) return;
                              const meta = resolvedWatchedMeta[id];
                              onClose();
                              onOpenMedia({
                                id,
                                title: info.title,
                                name: info.title,
                                mediaType: info.isTv ? 'tv' : 'movie',
                                poster: info.posterUrl,
                                year: meta?.year,
                              });
                            }}
                            className="flex items-center gap-2.5 min-w-0 cursor-pointer hover:opacity-85 transition"
                          >
                            {info.posterUrl ? (
                              <img
                                src={info.posterUrl}
                                alt={info.title}
                                className="h-14 w-10 rounded-lg object-cover shrink-0 bg-zinc-800"
                              />
                            ) : (
                              <div className="flex h-14 w-10 items-center justify-center rounded-lg bg-zinc-800/70 shrink-0">
                                {info.isTv ? (
                                  <Tv className="h-4 w-4 text-sky-400" />
                                ) : (
                                  <Film className="h-4 w-4 text-emerald-400" />
                                )}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <p className="font-semibold truncate">{info.title}</p>
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 ${info.isTv ? 'bg-sky-500/15 text-sky-400 border border-sky-500/30' : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'}`}>
                                  {info.isTv ? 'Serie' : 'Película'}
                                </span>
                              </div>
                              <p className={`text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                                {info.subtitle}
                              </p>
                            </div>
                          </div>
                          {onRemoveWatchedItem && (
                            <button
                              type="button"
                              onClick={() => onRemoveWatchedItem(id)}
                              title="Quitar de Vistos"
                              className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500 transition shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
