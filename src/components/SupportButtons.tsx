import { useEffect, useRef, useState } from 'react';

const DEFAULT_MERCADOPAGO_URL = 'https://link.mercadopago.com.mx/cinestream';
const DEFAULT_PAYPAL_URL = 'https://paypal.me/alanemorales';

interface SupportButtonsProps {
  className?: string;
  variant?: 'header' | 'footer';
}

export function SupportButtons({
  className = '',
  variant = 'footer',
}: SupportButtonsProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const mpUrl =
    (import.meta.env.VITE_MERCADOPAGO_URL as string | undefined)?.trim() ||
    DEFAULT_MERCADOPAGO_URL;
  const ppUrl =
    (import.meta.env.VITE_PAYPAL_URL as string | undefined)?.trim() ||
    DEFAULT_PAYPAL_URL;

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!mpUrl && !ppUrl) return null;

  if (variant === 'header') {
    return (
      <div ref={wrapRef} className={`relative shrink-0 ${className}`}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-700/60 bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xs transition hover:bg-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-200 dark:hover:bg-amber-500/25"
        >
          <span>Donación</span>
          <span className="text-[9px] opacity-80">{open ? '\u25B2' : '\u25BC'}</span>
        </button>

        {open && (
          <div
            role="menu"
            className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 text-zinc-900 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {mpUrl && (
              <a
                role="menuitem"
                href={mpUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-[#009EE3]/15 dark:text-white dark:hover:bg-[#009EE3]/25"
              >
                <span>Mercado Pago</span>
                <span className="rounded bg-[#009EE3] px-1.5 py-0.5 text-[10px] font-semibold text-white">MX</span>
              </a>
            )}
            {ppUrl && (
              <a
                role="menuitem"
                href={ppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="mt-1 flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-[#0070BA]/15 dark:text-white dark:hover:bg-[#0070BA]/25"
              >
                <span>PayPal</span>
                <span className="rounded bg-[#0070BA] px-1.5 py-0.5 text-[10px] font-semibold text-white">Global</span>
              </a>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={`relative inline-flex justify-center ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex items-center gap-2 rounded-xl border border-amber-500/50 bg-amber-100 px-4 py-2 text-sm font-semibold text-amber-950 shadow transition hover:bg-amber-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-500"
      >
        <span>Donación</span>
        <span className="text-xs opacity-75">{open ? '\u25B2' : '\u25BC'}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 z-50 mb-2 w-56 rounded-xl border border-zinc-200 bg-white p-1.5 text-zinc-900 shadow-xl dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
        >
          {mpUrl && (
            <a
              role="menuitem"
              href={mpUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-[#009EE3]/15 dark:text-white dark:hover:bg-[#009EE3]/25"
            >
              <span>Mercado Pago</span>
              <span className="rounded bg-[#009EE3] px-1.5 py-0.5 text-[10px] font-semibold text-white">MX</span>
            </a>
          )}
          {ppUrl && (
            <a
              role="menuitem"
              href={ppUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="mt-1 flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-[#0070BA]/15 dark:text-white dark:hover:bg-[#0070BA]/25"
            >
              <span>PayPal</span>
              <span className="rounded bg-[#0070BA] px-1.5 py-0.5 text-[10px] font-semibold text-white">Global</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
