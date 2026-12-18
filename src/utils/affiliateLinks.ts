export interface AffiliateAction {
  platform: string;
  label: string;
  url: string;
  badge: string;
}

export function buildAffiliateActions(
  title: string,
  originalTitle: string,
  providers: { free: string[]; flatrate: string[]; rent: string[] }
): AffiliateAction[] {
  const amazonTag = (
    (import.meta.env.VITE_AMAZON_MX_TAG as string | undefined) || 'cinestream06-20'
  ).trim();
  const query = encodeURIComponent((originalTitle || title || '').trim());
  if (!query) return [];

  const actions: AffiliateAction[] = [];
  const all = [
    ...(providers?.free || []),
    ...(providers?.flatrate || []),
    ...(providers?.rent || []),
  ].map((p) => p.toLowerCase());

  const hasPrime = all.some((p) => p.includes('amazon') || p.includes('prime'));
  const hasRentOrFlatrate = (providers?.rent || []).length > 0 || (providers?.flatrate || []).length > 0;

  if (hasPrime || hasRentOrFlatrate) {
    const base = `https://www.amazon.com.mx/s?k=${query}&i=instant-video`;
    actions.push({
      platform: 'Prime Video MX',
      label: hasPrime ? 'Ver en Prime Video MX' : 'Buscar en Amazon MX',
      url: amazonTag ? `${base}&tag=${encodeURIComponent(amazonTag)}` : base,
      badge: hasPrime ? 'Tag cinestream06-20' : 'Renta / Compra',
    });
  }

  return actions;
}

export async function resolveAffiliateActions(params: {
  mediaId?: number | null;
  title: string;
  originalTitle?: string;
  mediaType?: 'movie' | 'tv';
  year?: string | number | null;
  providers?: { free: string[]; flatrate: string[]; rent: string[] };
}): Promise<AffiliateAction[]> {
  const actions: AffiliateAction[] = [];

  // 1. Enlaces directos guardados en Supabase (Amazon / Apple) + Apple TV MX automático
  try {
    const qs = new URLSearchParams({
      title: params.title || '',
      originalTitle: params.originalTitle || '',
      mediaType: params.mediaType || 'movie',
      year: params.year ? String(params.year).slice(0, 4) : '',
      mediaId: params.mediaId != null ? String(params.mediaId) : '',
    });
    const r = await fetch(`/api/affiliate-resolve?${qs.toString()}`);
    if (r.ok) {
      const data = await r.json();
      if (Array.isArray(data?.actions)) {
        actions.push(...data.actions);
      }
    }
  } catch {}

  // 2. Fallback con tag cinestream06-20 para generar tráfico inicial en Amazon MX
  const hasAmazonAlready = actions.some((a) => a.platform.toLowerCase().includes('amazon') || a.platform.toLowerCase().includes('prime'));
  if (!hasAmazonAlready && params.providers) {
    const fallback = buildAffiliateActions(
      params.title,
      params.originalTitle || params.title,
      params.providers
    );
    actions.push(...fallback);
  }

  return actions;
}

export function trackAffiliateClick(payload: {
  platform: string;
  title?: string | null;
  mediaId?: number | null;
  mediaType?: 'movie' | 'tv' | null;
  placement?: string;
}): void {
  try {
    const excluded = localStorage.getItem('cinestream_ignore_visits') === '1';
    const body = JSON.stringify({ ...payload, excluded });
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/affiliate-click', blob);
      return;
    }
    fetch('/api/affiliate-click', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
