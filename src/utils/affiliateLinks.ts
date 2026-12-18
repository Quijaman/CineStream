export interface AffiliateAction {
  platform: string;
  label: string;
  url: string;
  badge: string;
}

// Ya no generamos enlaces de buscador; solo devolvemos enlaces directos verificados.
export function buildAffiliateActions(
  _title: string,
  _originalTitle: string,
  _providers: { free: string[]; flatrate: string[]; rent: string[] }
): AffiliateAction[] {
  return [];
}

export async function resolveAffiliateActions(params: {
  title: string;
  originalTitle?: string;
  mediaType?: 'movie' | 'tv';
  year?: string | number | null;
}): Promise<AffiliateAction[]> {
  try {
    const qs = new URLSearchParams({
      title: params.title || '',
      originalTitle: params.originalTitle || '',
      mediaType: params.mediaType || 'movie',
      year: params.year ? String(params.year).slice(0, 4) : '',
    });
    const r = await fetch(`/api/affiliate-resolve?${qs.toString()}`);
    if (!r.ok) return [];
    const data = await r.json();
    return Array.isArray(data?.actions) ? data.actions : [];
  } catch {
    return [];
  }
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
