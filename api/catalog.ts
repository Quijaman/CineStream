import type { VercelRequest, VercelResponse } from '@vercel/node';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const OMDB_BASE = 'https://www.omdbapi.com/';

export default async function handler(req: VercelRequest, res: VercelResponse) {
    const parsedUrlSearch = (() => {
      try {
        const rawUrl = String((req as any)?.url || '');
        const idx = rawUrl.indexOf('?');
        return new URLSearchParams(idx >= 0 ? rawUrl.slice(idx + 1) : '');
      } catch {
        return new URLSearchParams();
      }
    })();
    const qObj = ((req as any)?.query || {}) as Record<string, string | string[]>;
    const readParam = (key: string) => {
      const v = qObj[key];
      if (Array.isArray(v)) return String(v[0] ?? '').trim();
      if (v !== undefined && v !== null) return String(v).trim();
      return String(parsedUrlSearch.get(key) || '').trim();
    };
    const international = readParam('international') === 'true';
    const originLang = readParam('originLang').toLowerCase();
    const MX_PROVIDER_IDS: Record<string, string> = {
      netflix: '8',
      amazon: '119|9',
      max: '1899|384',
      disney: '337',
      apple: '350|2',
      'mercado play': '2077',
      tubi: '73',
      mubi: '11',
      vix: '457',
      claro: '167',
      youtube: '192|235',
    };
    const rawPlat = (req as any)?.query?.platform;
    const platformParam = String(Array.isArray(rawPlat) ? rawPlat[0] : rawPlat ?? '').trim().toLowerCase();
    const providerIds = MX_PROVIDER_IDS[platformParam] || '';
      res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=7200');
  const TMDB_KEY = process.env.TMDB_API_KEY;
  const OMDB_KEY = process.env.OMDB_API_KEY;

  if (!TMDB_KEY) {
    return res.status(500).json({ error: 'Falta TMDB_API_KEY en las variables de entorno.' });
  }

  const {
    mediaType = 'movie',
    tab = 'newest',
    query = '',
    genre = '',
    yearFrom = '',
    yearTo = '',
    access = '',
    certifiedOnly = 'false',
    page = '1',
  } = req.query as Record<string, string>;

  try {
    let endpoint = '';
    const params = new URLSearchParams({
      api_key: TMDB_KEY,
      language: 'es-MX',
      page,
      include_adult: 'false',
    });

    if (query.trim()) {
      endpoint = `${TMDB_BASE}/search/${mediaType}`;
      params.set('query', query.trim());
    } else if (tab === 'popular') {
      endpoint = `${TMDB_BASE}/trending/${mediaType}/day`;
    } else {
      endpoint = `${TMDB_BASE}/discover/${mediaType}`;
      params.set('watch_region', 'MX');

      if (access === 'free') params.set('with_watch_monetization_types', 'free|ads');
      else if ((access === 'flatrate' || access === 'streaming')) params.set('with_watch_monetization_types', 'flatrate');
      else if (access === 'rent') params.set('with_watch_monetization_types', 'rent|buy');
      else params.set('with_watch_monetization_types', 'flatrate|free|ads|rent|buy');

      if (genre) params.set('with_genres', genre);
      const dateField = mediaType === 'movie' ? 'primary_release_date' : 'first_air_date';

      if (tab === 'newest') {
        const today = new Date().toISOString().split('T')[0];
        const twoMonthsAgo = new Date(Date.now() - 75 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
        params.set(`${dateField}.gte`, yearFrom ? `${yearFrom}-01-01` : twoMonthsAgo);
        params.set(`${dateField}.lte`, yearTo ? `${yearTo}-12-31` : today);
        params.set('sort_by', String(tab) === 'top_rated' ? 'vote_average.desc' : 'popularity.desc');
      if (String(tab) === 'top_rated') { params.set('vote_count.gte', '80'); }
      if (providerIds) { params.set('watch_region', 'MX'); params.set('with_watch_providers', providerIds); }
      if (originLang) { params.delete('without_original_language'); params.set('with_original_language', originLang); } else if (international) { params.delete('with_original_language'); params.set('without_original_language', 'en'); }
      if (originLang) { params.delete('without_original_language'); params.set('with_original_language', originLang); } else if (international) { params.delete('with_original_language'); params.set('without_original_language', 'en'); }
        params.set('vote_count.gte', '15');
      } else if (String(tab) === 'top_rated') {
        params.set('sort_by', 'vote_average.desc');
      if (originLang) { params.delete('without_original_language'); params.set('with_original_language', originLang); } else if (international) { params.delete('with_original_language'); params.set('without_original_language', 'en'); }
        params.set('vote_count.gte', mediaType === 'movie' ? '1500' : '600');
        if (yearFrom) params.set(`${dateField}.gte`, `${yearFrom}-01-01`);
        if (yearTo) params.set(`${dateField}.lte`, `${yearTo}-12-31`);
      } else {
        params.set('sort_by', String(tab) === 'top_rated' ? 'vote_average.desc' : 'popularity.desc');
      if (String(tab) === 'top_rated') { params.set('vote_count.gte', '80'); }
      if (providerIds) { params.set('watch_region', 'MX'); params.set('with_watch_providers', providerIds); }
      if (originLang) { params.delete('without_original_language'); params.set('with_original_language', originLang); } else if (international) { params.delete('with_original_language'); params.set('without_original_language', 'en'); }
      if (originLang) { params.delete('without_original_language'); params.set('with_original_language', originLang); } else if (international) { params.delete('with_original_language'); params.set('without_original_language', 'en'); }
        params.set('vote_count.gte', '40');
        if (yearFrom) params.set(`${dateField}.gte`, `${yearFrom}-01-01`);
        if (yearTo) params.set(`${dateField}.lte`, `${yearTo}-12-31`);
      }
    }

    const tmdbRes = await fetch(`${endpoint}?${params.toString()}`);
    const tmdbData = await tmdbRes.json();
    const rawItems = (tmdbData.results || []).slice(0, 16);

    const enriched = await Promise.all(
      rawItems.map(async (item: any) => {
        const title = item.title || item.name;
        const originalTitle = item.original_title || item.original_name || title;
        const releaseDate = item.release_date || item.first_air_date || '';
        const year = releaseDate ? releaseDate.slice(0, 4) : 'N/A';

        const detailUrl = `${TMDB_BASE}/${mediaType}/${item.id}?api_key=${TMDB_KEY}&language=es-MX&append_to_response=external_ids,watch/providers`;
        const detailRes = await fetch(detailUrl);
        const detail = await detailRes.json();

        const imdbId = detail?.external_ids?.imdb_id || null;
        const mxProviders = detail?.['watch/providers']?.results?.MX || {};

        const freeList = [...(mxProviders.free || []), ...(mxProviders.ads || [])].map((p: any) => p.provider_name);
        const subList = (mxProviders.flatrate || []).map((p: any) => p.provider_name);
        const rentList = [...(mxProviders.rent || []), ...(mxProviders.buy || [])].map((p: any) => p.provider_name);

        let accessModel: 'free' | 'flatrate' | 'rent' | 'unavailable' = 'unavailable';
        if (freeList.length > 0) accessModel = 'free';
        else if (subList.length > 0) accessModel = 'flatrate';
        else if (rentList.length > 0) accessModel = 'rent';

        let rtScore: number | null = null;
        let imdbRating: string = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
        let awards = '';

        if (OMDB_KEY && imdbId) {
          try {
            const omdbRes = await fetch(`${OMDB_BASE}?i=${imdbId}&apikey=${OMDB_KEY}`);
            const omdb = await omdbRes.json();
            if (omdb.Response === 'True') {
              if (omdb.imdbRating && omdb.imdbRating !== 'N/A') imdbRating = omdb.imdbRating;
              awards = omdb.Awards || '';
              const rtEntry = (omdb.Ratings || []).find((r: any) => r.Source === 'Rotten Tomatoes');
              if (rtEntry?.Value) rtScore = parseInt(rtEntry.Value.replace('%', ''), 10);
            }
          } catch {}
        }

        const effectiveScore = rtScore ?? Math.round((item.vote_average || 0) * 10);
        const certifiedFresh = rtScore !== null ? rtScore >= 75 && item.vote_count >= 80 : item.vote_average >= 7.6 && item.vote_count >= 250;

        return {
          id: item.id,
          imdbId,
          mediaType,
          title,
          originalTitle,
          year,
          releaseDate,
          overview: item.overview || 'Sin descripción disponible en español.',
          poster: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
          backdrop: item.backdrop_path ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}` : null,
          rtScore: effectiveScore,
          isRealRt: rtScore !== null,
          imdbRating,
          certifiedFresh,
          awards,
          accessModel,
          providers: {
            free: [...new Set(freeList)],
            flatrate: [...new Set(subList)],
            rent: [...new Set(rentList)],
          },
          rtSearchUrl: `https://www.rottentomatoes.com/search?search=${encodeURIComponent(originalTitle)}`,
        };
      })
    );

    const finalResults = certifiedOnly === 'true' ? enriched.filter((x) => x.certifiedFresh) : enriched;
    return res.status(200).json({ page: tmdbData.page || 1, totalPages: tmdbData.total_pages || 1, results: finalResults });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Error consultando catálogo.' });
  }
}
