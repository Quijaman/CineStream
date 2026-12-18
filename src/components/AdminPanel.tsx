import React, { useCallback, useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { RefreshCw, Server, Database, ShieldCheck, ExternalLink, X } from 'lucide-react';
import { supabase } from '../lib/supabase';

type DeploymentItem = {
  id: string;
  url: string;
  state: string;
  target: string;
  createdAt: number;
  branch: string | null;
  commitMessage: string | null;
  commitSha: string | null;
};

type OverviewResponse = {
  ok: boolean;
  admin: { email: string; id: string };
  supabase: {
    watchlistTotal: number | null;
    watchedTotal: number | null;
    watchlistError: string | null;
    watchedError: string | null;
    recentWatchlist: Array<{
      media_id: number;
      media_type?: string | null;
      title?: string | null;
      created_at?: string | null;
    }>;
  };
  vercel: {
    configured: boolean;
    deployments: DeploymentItem[];
  };
  users?: {
    total: number;
    newCount: number;
    seenAt: string;
    recent: Array<{
      id: string;
      email: string | null;
      created_at: string;
      isNew: boolean;
    }>;
  };
  affiliateClicks?: {
    total: number;
    last7d: number;
    byPlatform: Record<string, number>;
  };
  visits?: {
    total: number;
    last24h: number;
    last7d: number;
  };
  checkedAt: string;
};

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isLight: boolean;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ isOpen, onClose, user, isLight }) => {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    if (!supabase) {
      setError('Supabase no está configurado.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) {
        setError('Necesitas una sesión activa para consultar el panel.');
        return;
      }

      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || `Error ${res.status}`);
        return;
      }
      setData(json);
    } catch (e: any) {
      setError(e?.message || 'Error al cargar el resumen.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleMarkSeen = async () => {
    if (!supabase) return;
    const { data: s } = await supabase.auth.getSession();
    const token = s?.session?.access_token;
    if (!token) return;
    await fetch('/api/admin/mark-seen', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    await loadOverview();
  };

  useEffect(() => {
    if (isOpen && user) {
      loadOverview();
    }
  }, [isOpen, user, loadOverview]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-6 backdrop-blur-sm">
      <div
        className={`w-full max-w-4xl max-h-[88vh] overflow-y-auto rounded-2xl border p-4 sm:p-6 shadow-2xl ${
          isLight
            ? 'bg-stone-50 text-stone-900 border-stone-200'
            : 'bg-zinc-950 text-zinc-100 border-white/10'
        }`}
      >
        <div className="flex items-center justify-between gap-3 border-b pb-3 ${isLight ? 'border-stone-200' : 'border-white/10'}">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-rose-500" />
            <div>
              <h2 className="text-lg font-bold">Panel de Administración · CineStream</h2>
              <p className="text-xs opacity-70">{user?.email || 'Sin sesión'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadOverview}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar panel"
              className="rounded-lg border border-white/15 p-1.5 hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

                        {/* Métricas de usuarios registrados, nuevos registros y visitas */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/[0.03] border-white/10 text-zinc-100'} rounded-xl border p-3.5`}>
            <div className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>Usuarios registrados</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{data?.users?.total ?? '—'}</div>
          </div>

          <div className={`${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/[0.03] border-white/10 text-zinc-100'} rounded-xl border p-3.5 flex items-center justify-between gap-3`}>
            <div className="min-w-0">
              <div className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>Nuevos registros</div>
              <div className={`mt-1 text-2xl font-bold tabular-nums ${(data?.users?.newCount ?? 0) > 0 ? (isLight ? 'text-rose-600' : 'text-rose-400') : ''}`}>
                {data?.users?.newCount ?? 0}
              </div>
            </div>
            {(data?.users?.newCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={handleMarkSeen}
                className="shrink-0 whitespace-nowrap rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors"
              >
                Marcar vistos
              </button>
            )}
          </div>

          <div className={`${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/[0.03] border-white/10 text-zinc-100'} rounded-xl border p-3.5`}>
            <div className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>Visitas (sin ti)</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">{data?.visits?.total ?? '—'}</div>
          </div>

          <div className={`${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/[0.03] border-white/10 text-zinc-100'} rounded-xl border p-3.5`}>
            <div className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>24h / 7 días</div>
            <div className="mt-1 text-2xl font-bold tabular-nums">
              {data?.visits?.last24h ?? 0} <span className={isLight ? 'text-stone-400 font-normal' : 'text-zinc-500 font-normal'}>/</span> {data?.visits?.last7d ?? 0}
            </div>
          </div>
        </div>

        {/* Métricas de clics de afiliados */}
        <div className={`mt-3 rounded-xl border p-3.5 ${isLight ? 'bg-white border-stone-200 text-stone-900' : 'bg-white/[0.03] border-white/10 text-zinc-100'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className={`text-xs font-medium ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>Clics de afiliados (sin ti)</div>
              <div className="mt-0.5 text-xl font-bold tabular-nums">
                {data?.affiliateClicks?.total ?? 0}{' '}
                <span className={`text-xs font-normal ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
                  ({data?.affiliateClicks?.last7d ?? 0} últimos 7d)
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {Object.entries(data?.affiliateClicks?.byPlatform || {}).map(([platform, count]) => (
                <span
                  key={platform}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${isLight ? 'border-stone-200 bg-stone-50 text-stone-700' : 'border-white/10 bg-white/5 text-zinc-300'}`}
                >
                  {platform}: <strong className="tabular-nums">{count}</strong>
                </span>
              ))}
              {Object.keys(data?.affiliateClicks?.byPlatform || {}).length === 0 && (
                <span className={`text-xs ${isLight ? 'text-stone-400' : 'text-zinc-500'}`}>Sin clics registrados aún</span>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
            {error}
          </div>
        )}


        {data && (data.supabase.watchlistError || data.supabase.watchedError) && (
          <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
            {data.supabase.watchlistError && <div>Watchlist: {data.supabase.watchlistError}</div>}
            {data.supabase.watchedError && <div>Vistos: {data.supabase.watchedError}</div>}
          </div>
        )}

        {data && (
          <div className="mt-4 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <div className="flex items-center gap-2 text-xs opacity-75">
                  <Database className="h-4 w-4 text-sky-400" />
                  <span>Watchlist (Supabase)</span>
                </div>
                <p className="mt-1.5 text-2xl font-bold">
                  {data.supabase.watchlistTotal ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <div className="flex items-center gap-2 text-xs opacity-75">
                  <Database className="h-4 w-4 text-emerald-400" />
                  <span>Vistos (Supabase)</span>
                </div>
                <p className="mt-1.5 text-2xl font-bold">
                  {data.supabase.watchedTotal ?? '—'}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                <div className="flex items-center gap-2 text-xs opacity-75">
                  <Server className="h-4 w-4 text-amber-400" />
                  <span>Última revisión</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold">
                  {new Date(data.checkedAt).toLocaleTimeString('es-MX')}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <h3 className="text-sm font-bold mb-3">Deployments recientes (Vercel)</h3>
              {!data.vercel.configured ? (
                <p className="text-xs opacity-70">
                  Configura <code>VERCEL_TOKEN</code> en Vercel para ver el historial aquí.
                </p>
              ) : (
                <div className="space-y-2">
                  {data.vercel.deployments.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold mr-2">[{d.state}]</span>
                        <span className="opacity-80">{d.commitMessage || d.target}</span>
                        {d.commitSha && (
                          <span className="ml-2 opacity-50">({d.commitSha})</span>
                        )}
                      </div>
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sky-400 hover:underline shrink-0"
                      >
                        Abrir <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-white/5 p-4">
              <h3 className="text-sm font-bold mb-3">Actividad reciente en watchlist</h3>
              <div className="space-y-1.5 text-xs">
                {data.supabase.recentWatchlist.map((row, i) => (
                  <div
                    key={`${row.media_id}-${i}`}
                    className="flex items-center justify-between border-b border-white/5 pb-1.5 last:border-none"
                  >
                    <span className="truncate font-medium">
                      {row.title || `ID #${row.media_id}`}{' '}
                      <span className="opacity-50">({row.media_type || 'media'})</span>
                    </span>
                    <span className="opacity-60 shrink-0 ml-2">
                      {row.created_at
                        ? new Date(row.created_at).toLocaleDateString('es-MX')
                        : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
