import React, { useState } from 'react';
import { X, Mail, Lock, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
}

export function AuthModal({ isOpen, onClose, isLight }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    if (!supabase) {
      setError('Supabase no está configurado. Revisa tus variables VITE_SUPABASE_.');
      return;
    }

    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpError) throw signUpError;
        setMessage('¡Cuenta creada! Revisa tu correo si Supabase solicita confirmación, o inicia sesión.');
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        onClose();
      }
    } catch (err: any) {
      const msg = err?.message || 'Ocurrió un error al autenticar.';
      if (msg.includes('Invalid login credentials')) {
        setError('Correo o contraseña incorrectos.');
      } else if (msg.includes('User already registered')) {
        setError('Este correo ya está registrado. Intenta iniciar sesión.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border shadow-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-5 transition-all ${
          isLight
            ? 'bg-white border-stone-200 text-stone-900'
            : 'bg-zinc-950 border-white/10 text-zinc-100'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight">
              {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
            </h2>
            <p className={`text-xs ${isLight ? 'text-stone-500' : 'text-zinc-400'}`}>
              Sincroniza tu lista «Por ver» y vistos en todos tus dispositivos.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className={`p-2 rounded-full transition touch-manipulation ${
              isLight ? 'hover:bg-stone-100 text-stone-600' : 'hover:bg-zinc-800 text-zinc-400'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div
          className={`grid grid-cols-2 p-1 rounded-2xl border ${
            isLight ? 'bg-stone-100 border-stone-200' : 'bg-zinc-900 border-white/10'
          }`}
        >
          <button
            type="button"
            onClick={() => { setMode('login'); setError(null); setMessage(null); }}
            className={`py-2 text-xs font-semibold rounded-xl transition ${
              mode === 'login'
                ? 'bg-rose-600 text-white shadow'
                : isLight
                  ? 'text-stone-600 hover:text-stone-900'
                  : 'text-zinc-400 hover:text-white'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(null); setMessage(null); }}
            className={`py-2 text-xs font-semibold rounded-xl transition ${
              mode === 'signup'
                ? 'bg-rose-600 text-white shadow'
                : isLight
                  ? 'text-stone-600 hover:text-stone-900'
                  : 'text-zinc-400 hover:text-white'
            }`}
          >
            Registrarme
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className={`text-xs font-medium ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
              Correo electrónico
            </label>
            <div className="relative">
              <Mail className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-stone-400' : 'text-zinc-500'}`} />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:border-rose-500 transition ${
                  isLight
                    ? 'bg-stone-50 border-stone-200 text-stone-900 placeholder:text-stone-400'
                    : 'bg-zinc-900 border-white/10 text-white placeholder:text-zinc-500'
                }`}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className={`text-xs font-medium ${isLight ? 'text-stone-600' : 'text-zinc-400'}`}>
              Contraseña
            </label>
            <div className="relative">
              <Lock className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 ${isLight ? 'text-stone-400' : 'text-zinc-500'}`} />
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className={`w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:border-rose-500 transition ${
                  isLight
                    ? 'bg-stone-50 border-stone-200 text-stone-900 placeholder:text-stone-400'
                    : 'bg-zinc-900 border-white/10 text-white placeholder:text-zinc-500'
                }`}
              />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {message && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-sm font-semibold transition flex items-center justify-center gap-2 touch-manipulation active:scale-[0.99]"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === 'login' ? 'Entrar a CineStream' : 'Crear mi cuenta'}
          </button>
        </form>
      </div>
    </div>
  );
}
