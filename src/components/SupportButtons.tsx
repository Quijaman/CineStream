const DEFAULT_MERCADOPAGO_URL = 'https://link.mercadopago.com.mx/cinestream';
const DEFAULT_PAYPAL_URL = 'https://paypal.me/alanemorales';

export function SupportButtons({ className = '' }: { className?: string }) {
  const mpUrl =
    (import.meta.env.VITE_MERCADOPAGO_URL as string | undefined)?.trim() ||
    DEFAULT_MERCADOPAGO_URL;
  const ppUrl =
    (import.meta.env.VITE_PAYPAL_URL as string | undefined)?.trim() ||
    DEFAULT_PAYPAL_URL;

  if (!mpUrl && !ppUrl) return null;

  return (
    <div
      className={`mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-3 rounded-xl border border-zinc-700/80 bg-zinc-900/90 px-4 py-3 shadow-lg ${className}`}
    >
      <span className="text-sm font-medium text-zinc-200">
        Apoya CineStream MX:
      </span>

      {mpUrl && (
        <a
          href={mpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-[#009EE3] px-4 py-2 text-sm font-bold text-white shadow transition hover:scale-[1.02] hover:brightness-110"
        >
          Mercado Pago
        </a>
      )}

      {ppUrl && (
        <a
          href={ppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg bg-[#0070BA] px-4 py-2 text-sm font-bold text-white shadow transition hover:scale-[1.02] hover:brightness-110"
        >
          PayPal
        </a>
      )}
    </div>
  );
}
