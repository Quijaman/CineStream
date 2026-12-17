import React, { useState } from 'react';
import { X, Bookmark, CheckCircle2, LogOut, Mail, User as UserIcon, Trash2, Sparkles } from 'lucide-react';
import type { User } from '@supabase/supabase-js';

export interface PanelMediaItem {
  id: number | string;
  title?: string;
  name?: string;
  mediaType?: string;
  posterPath?: string | null;
  releaseDate?: string;
}

interface UserPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isLight: boolean;
  watchlist: PanelMediaItem[];
  watchedIds: number[];
  onRemoveWatchlist: (id: number | string) => void;
  onClearWatched: () => void;
  onSignOut: () => Promise<void> | void;
}

export const UserPanelModal: React.FC<UserPanelModalProps> = ({
  isOpen,
  onClose,
  user,
  isLight,
  watchlist,
  watchedIds,
  onRemoveWatchlist,
  onClearWatched,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'watchlist' | 'watched'>('overview');
  const [signingOut, setSigningOut] = useState(false);

  if (!isOpen || !user) return null;

  const displayName =
    (user.user_metadata?.full_name as string | undefined)?.trim() ||
    user.email?.split('@')[0] ||
    'Miembro';

  const handleSignOutClick = async () => {
    setSigningOut(true);
    try {
      await onSignOut();
      onClose();
    } finally {
      setSigningOut(false);
    }
  };

  const surfaceCls = isLight
    ? 'bg-white text-zinc-900 border-stone-200'
    : 'bg-zinc-950 text-zinc-100 border-white/10';

  const cardSubtleCls = isLight
    ? 'bg-stone-50 border-stone-200'
    : 'bg-zinc-900/70 border-white/10';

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

        {/* Encabezado del perfil */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-current/10 pr-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-600/15 text-rose-500 font-bold text-base">
              {displayName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight">{displayName}</h2>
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

        {/* Navegación interna del panel */}
        <div className={`mt-4 flex gap-1.5 rounded-xl p-1 text-xs font-semibold ${isLight ? 'bg-stone-100' : 'bg-zinc-900'}`}>
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex-1 rounded-lg py-2 transition ${
              activeTab === 'overview' ? 'bg-rose-600 text-white' : isLight ? 'text-zinc-600' : 'text-zinc-400'
            }`}
          >
            Resumen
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

        {/* Contenido según pestaña */}
        <div className="mt-4 max-h-80 overflow-y-auto pr-1">
          {activeTab === 'overview' && (
            <div className="space-y-3">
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

              <div className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${cardSubtleCls}`}>
                <div className="flex items-center gap-1.5 font-semibold">
                  <UserIcon className="h-3.5 w-3.5 text-rose-500" />
                  <span>Detalles de cuenta</span>
                </div>
                <p className={isLight ? 'text-zinc-600' : 'text-zinc-400'}>
                  Nombre visible: <span className="font-medium">{displayName}</span>
                </p>
                <p className={isLight ? 'text-zinc-600' : 'text-zinc-400'}>
                  Estado de correo:{' '}
                  <span className="font-medium">
                    {user.email_confirmed_at ? 'Verificado' : 'Pendiente de verificación'}
                  </span>
                </p>
                <p className={`flex items-center gap-1 pt-1 text-[11px] ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  <Sparkles className="h-3 w-3 text-amber-500" />
                  <span>Tus listas se sincronizan automáticamente con tu cuenta.</span>
                </p>
              </div>
            </div>
          )}

          {activeTab === 'watchlist' && (
            <div className="space-y-2">
              {watchlist.length === 0 ? (
                <p className={`py-8 text-center text-xs ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                  Aún no tienes títulos en tu lista.
                </p>
              ) : (
                watchlist.map((item) => {
                  const label = item.title || item.name || `Título #${item.id}`;
                  return (
                    <div
                      key={String(item.id)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${cardSubtleCls}`}
                    >
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{label}</p>
                        <p className={`text-[11px] capitalize ${isLight ? 'text-zinc-500' : 'text-zinc-400'}`}>
                          {item.mediaType === 'tv' ? 'Serie' : 'Película'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveWatchlist(item.id)}
                        title="Quitar de Mi Lista"
                        className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/10 hover:text-red-500 transition"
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
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {watchedIds.map((id) => (
                      <div
                        key={id}
                        className={`rounded-xl border px-3 py-2 text-xs font-medium ${cardSubtleCls}`}
                      >
                        ID #{id}
                      </div>
                    ))}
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
