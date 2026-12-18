import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient } from '@supabase/supabase-js';

const TMDB_BASE = 'https://api.themoviedb.org/3';
const OMDB_BASE = 'https://www.omdbapi.com/';

function applyInternationalParamsToUrl(targetUrl: string, international: boolean, originLang: string): string {
  if (!international && !originLang) return targetUrl;
  try {
    const u = new URL(targetUrl);
    u.searchParams.delete('without_original_language');
    u.searchParams.delete('with_original_language');
    if (originLang) {
      u.searchParams.set('with_original_language', originLang);
    } else if (international) {
      u.searchParams.set('without_original_language', 'en');
    }
    return u.toString();
  } catch {
    return targetUrl;
  }
}

function filterInternationalList<T extends Record<string, any>>(list: T[], international: boolean, originLang: string): T[] {
  if (!international && !originLang) return list;
  const targetLang = originLang.trim().toLowerCase();
  return list.filter((item) => {
    const lang = String(item?.originalLanguage || item?.original_language || '').trim().toLowerCase();
    if (targetLang) return lang === targetLang;
    return lang !== '' && lang !== 'en';
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
    const rawUrlStr = String((req as any)?.url || '');
    const qIdx = rawUrlStr.indexOf('?');
    const urlSearch = new URLSearchParams(qIdx >= 0 ? rawUrlStr.slice(qIdx + 1) : '');
    const qMap = ((req as any)?.query || {}) as Record<string, string | string[]>;
    const getIntlParam = (k: string) => {
      const val = qMap[k];
      if (Array.isArray(val)) return String(val[0] ?? '').trim();
      if (val !== undefined && val !== null) return String(val).trim();
      return String(urlSearch.get(k) || '').trim();
    };
    const international = getIntlParam('international') === 'true';
    const originLang = getIntlParam('originLang').toLowerCase();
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
  const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  const sb = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
  let omdbCallsThisRequest = 0;
  const MAX_OMDB_CALLS = 4;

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
        let isRealRt = false;
        let imdbRating: string = item.vote_average ? item.vote_average.toFixed(1) : 'N/A';
        let awards = '';

        let cachedEntry: any = null;
        if (sb && imdbId) {
          try {
            const { data: cRow } = await sb
              .from('rt_cache')
              .select('rt_score, imdb_rating, awards, updated_at')
              .eq('imdb_id', imdbId)
              .maybeSingle();
            if (cRow) cachedEntry = cRow;
          } catch {}
        }

        const nowMs = Date.now();
        const ageDays = cachedEntry?.updated_at
          ? (nowMs - new Date(cachedEntry.updated_at).getTime()) / (1000 * 60 * 60 * 24)
          : Infinity;

        const hasFreshRealRt = cachedEntry && cachedEntry.rt_score !== null && ageDays < 90;
        const hasFreshEmpty = cachedEntry && cachedEntry.rt_score === null && ageDays < 14;

        if (cachedEntry) {
          if (cachedEntry.rt_score !== null && cachedEntry.rt_score > 0) {
            rtScore = Number(cachedEntry.rt_score);
            isRealRt = true;
          }
          if (cachedEntry.imdb_rating && cachedEntry.imdb_rating !== 'N/A') {
            imdbRating = cachedEntry.imdb_rating;
          }
          if (cachedEntry.awards) awards = cachedEntry.awards;
        }

        const shouldCallOmdb =
          Boolean(OMDB_KEY && imdbId) &&
          !hasFreshRealRt &&
          !hasFreshEmpty &&
          omdbCallsThisRequest < MAX_OMDB_CALLS;

        if (shouldCallOmdb) {
          omdbCallsThisRequest += 1;
          try {
            const omdbRes = await fetch(`${OMDB_BASE}?i=${imdbId}&apikey=${OMDB_KEY}`, {
              signal: AbortSignal.timeout(6000),
            });
            const omdb = await omdbRes.json();
            if (omdb.Response === 'True') {
              if (omdb.imdbRating && omdb.imdbRating !== 'N/A') imdbRating = omdb.imdbRating;
              awards = omdb.Awards || '';
              const rtEntry = (omdb.Ratings || []).find((r: any) => r.Source === 'Rotten Tomatoes');
              if (rtEntry?.Value) {
                const parsed = parseInt(rtEntry.Value.replace('%', ''), 10);
                if (Number.isFinite(parsed) && parsed > 0) {
                  rtScore = parsed;
                  isRealRt = true;
                }
              }
              if (sb) {
                try {
                  await sb.from('rt_cache').upsert({
                    imdb_id: imdbId,
                    rt_score: isRealRt ? rtScore : null,
                    imdb_rating: imdbRating,
                    awards,
                    updated_at: new Date().toISOString(),
                  });
                } catch {}
              }
            }
          } catch (omdbErr: any) {
            console.error('OMDb error:', imdbId, omdbErr?.message || omdbErr);
          }
        }
        const effectiveScore: number | null = isRealRt ? rtScore : null;
        const certifiedFresh = effectiveScore !== null ? effectiveScore >= 75 && (item.vote_count || 0) >= 80 : false;

        return {
          id: item.id,
          imdbId,
          mediaType,
          title,
          originalTitle,
          originalLanguage: String(item?.original_language || '').trim().toLowerCase(),
          year,
          releaseDate,
          overview: item.overview || 'Sin descripción disponible en español.',
          poster: item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null,
          backdrop: item.backdrop_path ? `https://image.tmdb.org/t/p/w1280${item.backdrop_path}` : null,
          rtScore: effectiveScore,
          isRealRt,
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

    const baseFiltered = certifiedOnly === 'true' ? enriched.filter((x) => x.certifiedFresh) : enriched;
    const finalResults = filterInternationalList(baseFiltered, international, originLang);
    return res.status(200).json({ page: tmdbData.page || 1, totalPages: tmdbData.total_pages || 1, results: finalResults });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Error consultando catálogo.' });
  }
}

