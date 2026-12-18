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
  const mpUrl =
    (import.meta.env.VITE_MERCADOPAGO_URL as string | undefined)?.trim() ||
    DEFAULT_MERCADOPAGO_URL;
  const ppUrl =
    (import.meta.env.VITE_PAYPAL_URL as string | undefined)?.trim() ||
    DEFAULT_PAYPAL_URL;

  if (!mpUrl && !ppUrl) return null;

  if (variant === 'header') {
    return (
      <div className={`flex shrink-0 items-center gap-1.5 ${className}`}>
        {mpUrl && (
          <a
            href={mpUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Apoyar con Mercado Pago"
            className="inline-flex items-center rounded-full border border-[#009EE3]/50 bg-[#009EE3]/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 transition hover:bg-[#009EE3] hover:text-white"
          >
            MP
          </a>
        )}
        {ppUrl && (
          <a
            href={ppUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Donar con PayPal"
            className="inline-flex items-center rounded-full border border-[#0070BA]/50 bg-[#0070BA]/15 px-2.5 py-1 text-[11px] font-semibold text-blue-200 transition hover:bg-[#0070BA] hover:text-white"
          >
            PayPal
          </a>
        )}
      </div>
    );
  }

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
