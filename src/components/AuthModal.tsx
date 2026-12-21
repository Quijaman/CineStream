import React, { useState, useEffect } from 'react';
import { X, Mail, Lock, Eye, EyeOff, User, Loader2, CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  isLight: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, isLight }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Escribe tu correo arriba para enviarte el enlace de recuperación.');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg('La conexión con Supabase no está configurada en este entorno.');
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setResetting(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin,
      });
      if (error) {
        setErrorMsg(error.message || 'No se pudo enviar el correo de recuperación.');
      } else {
        setInfoMsg('Te enviamos un enlace a tu correo para restablecer tu contraseña.');
      }
    } finally {
      setResetting(false);
    }
  };


  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setInfoMsg(null);
      setPassword('');
      setConfirmPassword('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setErrorMsg(null);
    setInfoMsg(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isSupabaseConfigured || !supabase) {
      setErrorMsg('La conexión con Supabase no está configurada en este entorno.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = fullName.trim();

    if (!cleanEmail || !password) {
      setErrorMsg('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    if (mode === 'register') {
      if (password.length < 6) {
        setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Las contraseñas no coinciden. Verifícalas antes de continuar.');
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(error.message || 'No fue posible iniciar sesión.');
        } else {
          onClose();
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: cleanName ? { full_name: cleanName } : undefined,
          },
        });

        if (error) {
          setErrorMsg(error.message || 'No fue posible completar el registro.');
        } else if (data.session) {
          onClose();
        } else {
          setInfoMsg(
            'Cuenta registrada. Te enviamos un enlace de confirmación a ' +
              cleanEmail +
              '. Revisa tu bandeja de entrada o carpeta de spam para activar tu acceso.'
          );
          setPassword('');
          setConfirmPassword('');
        }
      }
    } catch {
      setErrorMsg('Ocurrió un error inesperado al comunicarte con el servicio de autenticación.');
    } finally {
      setLoading(false);
    }
  };

  const surfaceCls = isLight
    ? 'bg-white text-zinc-900 border-stone-200'
    : 'bg-zinc-950 text-zinc-100 border-white/10';

  const inputCls = isLight
    ? 'bg-stone-50 border-stone-300 text-zinc-900 placeholder:text-zinc-400 focus:border-rose-500'
    : 'bg-zinc-900/90 border-white/10 text-zinc-100 placeholder:text-zinc-500 focus:border-rose-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className={`relative w-full max-w-md rounded-2xl border p-6 shadow-2xl transition-colors ${surfaceCls}`}>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar ventana de acceso"
          className={`absolute right-4 top-4 rounded-full p-1.5 transition ${
            isLight ? 'text-zinc-500 hover:bg-stone-100 hover:text-zinc-800' : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
          }`}
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-5">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-500 mb-2">
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Cuenta CineStream</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight">
            {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta de miembro'}
          </h2>
          <p className={`mt-1 text-xs leading-relaxed ${isLight ? 'text-zinc-600' : 'text-zinc-400'}`}>
            {mode === 'login'
              ? 'Accede a tu panel personal y mantén sincronizadas tu lista y tus vistos.'
              : 'Registra tu cuenta para guardar tu lista de seguimiento y tus títulos vistos en la nube.'}
          </p>
        </div>

        <div className={`grid grid-cols-2 gap-1 rounded-xl p-1 mb-5 text-xs font-semibold ${isLight ? 'bg-stone-100' : 'bg-zinc-900'}`}>
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`rounded-lg py-2 transition ${
              mode === 'login'
                ? 'bg-rose-600 text-white shadow-sm'
                : isLight
                ? 'text-zinc-600 hover:text-zinc-900'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Iniciar sesión
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`rounded-lg py-2 transition ${
              mode === 'register'
                ? 'bg-rose-600 text-white shadow-sm'
                : isLight
                ? 'text-zinc-600 hover:text-zinc-900'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Crear cuenta
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1">Nombre completo o apodo</label>
              <div className="relative">
                <User className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. Alan Morales"
                  autoComplete="name"
                  className={`w-full rounded-xl border pl-9 pr-3 py-2 text-sm outline-none transition ${inputCls}`}
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1">Correo electrónico</label>
            <div className="relative">
              <Mail className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                autoComplete="email"
                className={`w-full rounded-xl border pl-9 pr-3 py-2 text-sm outline-none transition ${inputCls}`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Contraseña</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Mínimo 6 caracteres' : 'Tu contraseña'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                className={`w-full rounded-xl border pl-9 pr-10 py-2 text-sm outline-none transition ${inputCls}`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 transition"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          {mode === 'login' && (
            <div className="flex justify-end -mt-1">
              <button
                type="button"
                disabled={resetting}
                onClick={handleForgotPassword}
                className="text-xs text-rose-500 hover:text-rose-400 hover:underline transition disabled:opacity-50"
              >
                {resetting ? 'Enviando enlace...' : '¿Olvidaste tu contraseña?'}
              </button>
            </div>
          )}
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium mb-1">Confirmar contraseña</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repite tu contraseña"
                  autoComplete="new-password"
                  className={`w-full rounded-xl border pl-9 pr-10 py-2 text-sm outline-none transition ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((v) => !v)}
                  aria-label={showConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  title={showConfirmPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200 transition"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-500">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 py-2.5 text-sm font-semibold text-white transition"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === 'login' ? 'Entrar a mi cuenta' : 'Registrarme'}
          </button>
        </form>
      </div>
    </div>
  );
};
