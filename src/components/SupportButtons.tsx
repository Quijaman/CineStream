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
    <div className={`flex flex-wrap items-center justify-center gap-2.5 ${className}`}>
      <span className="text-xs text-zinc-400">¿Te sirvió CineStream MX?</span>

      {mpUrl && (
        <a
          href={mpUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#009EE3] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
        >
          Apoyar con Mercado Pago
        </a>
      )}

      {ppUrl && (
        <a
          href={ppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0070BA] px-3 py-1.5 text-xs font-semibold text-white transition hover:brightness-110"
        >
          Donar con PayPal
        </a>
      )}
    </div>
  );
}
