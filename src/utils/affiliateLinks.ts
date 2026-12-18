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
  const amazonTag = (import.meta.env.VITE_AMAZON_MX_TAG as string | undefined)?.trim();
  const appleToken = (import.meta.env.VITE_APPLE_AFFILIATE_TOKEN as string | undefined)?.trim();
  const query = encodeURIComponent(originalTitle || title);
  const actions: AffiliateAction[] = [];

  const all = [...(providers?.free || []), ...(providers?.flatrate || []), ...(providers?.rent || [])].map((p) => p.toLowerCase());
  const hasPrime = all.some((p) => p.includes('amazon') || p.includes('prime'));
  const hasApple = all.some((p) => p.includes('apple'));

  if (hasPrime || (providers?.rent || []).length > 0 || (providers?.flatrate || []).length > 0) {
    const base = `https://www.amazon.com.mx/s?k=${query}&i=instant-video`;
    actions.push({
      platform: 'Prime Video MX',
      label: hasPrime ? 'Ver en Prime Video' : 'Buscar en Prime Video',
      url: amazonTag ? `${base}&tag=${encodeURIComponent(amazonTag)}` : base,
      badge: hasPrime ? 'Incluido / Canales' : 'Renta / Compra',
    });
  }

  if (hasApple || (providers?.rent || []).length > 0) {
    const base = `https://tv.apple.com/mx/search?term=${query}`;
    actions.push({
      platform: 'Apple TV MX',
      label: 'Ver o rentar en Apple TV',
      url: appleToken ? `${base}&at=${encodeURIComponent(appleToken)}` : base,
      badge: '4K / Renta',
    });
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
