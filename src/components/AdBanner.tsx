import React, { useEffect } from 'react';

interface AdBannerProps {
  slotId: string;
  format?: 'horizontal' | 'rectangle' | 'auto';
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

export const AdBanner: React.FC<AdBannerProps> = ({ slotId, format = 'auto', className = '' }) => {
  const clientId = import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined;

  useEffect(() => {
    if (!clientId) return;
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
  }, [clientId, slotId]);

  if (!clientId) return null;

  return (
    <div aria-label="Espacio publicitario" className={`w-full rounded-2xl border border-white/10 bg-zinc-900/50 p-3 text-center ${className}`}>
      <span className="block text-[10px] uppercase tracking-widest text-zinc-500 mb-1.5">Publicidad</span>
      <ins
        className="adsbygoogle block overflow-hidden"
        style={{ display: 'block', minHeight: format === 'rectangle' ? '250px' : '90px' }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
};
