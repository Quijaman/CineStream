import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

interface YoutubeFullMatch {
  videoId: string;
  title: string;
  channelTitle: string;
  url: string;
  source: 'youtube_api' | 'tmdb_provider';
}

function normalizeWords(input: string): string[] {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function translateAwardsToSpanish(raw: string): string {
  let s = raw.trim();
  if (!s || s === 'N/A') return '';
  s = s
    .replace(/Won (\d+) Oscars?\./gi, (_, n) => (Number(n) === 1 ? 'Ganó 1 Óscar.' : `Ganó ${n} premios Óscar.`))
    .replace(/Nominated for (\d+) Oscars?\./gi, (_, n) => (Number(n) === 1 ? 'Nominada a 1 Óscar.' : `Nominada a ${n} premios Óscar.`))
    .replace(/Won (\d+) Primetime Emmys?\./gi, (_, n) => (Number(n) === 1 ? 'Ganó 1 Primetime Emmy.' : `Ganó ${n} Primetime Emmys.`))
    .replace(/Nominated for (\d+) Primetime Emmys?\./gi, (_, n) => (Number(n) === 1 ? 'Nominada a 1 Primetime Emmy.' : `Nominada a ${n} Primetime Emmys.`))
    .replace(/Won (\d+) Golden Globes?\./gi, (_, n) => (Number(n) === 1 ? 'Ganó 1 Globo de Oro.' : `Ganó ${n} Globos de Oro.`))
    .replace(/Nominated for (\d+) Golden Globes?\./gi, (_, n) => (Number(n) === 1 ? 'Nominada a 1 Globo de Oro.' : `Nominada a ${n} Globos de Oro.`))
    .replace(/Won (\d+) BAFTA(?: Film)? Awards?\./gi, (_, n) => (Number(n) === 1 ? 'Ganó 1 premio BAFTA.' : `Ganó ${n} premios BAFTA.`))
    .replace(/Nominated for (\d+) BAFTA(?: Film)? Awards?\./gi, (_, n) => (Number(n) === 1 ? 'Nominada a 1 premio BAFTA.' : `Nominada a ${n} premios BAFTA.`))
    .replace(/Another (\d+) wins? & (\d+) nominations?(?: total)?/gi, (_, w, nom) => `Además, ${w} ${Number(w) === 1 ? 'premio' : 'premios'} y ${nom} ${Number(nom) === 1 ? 'nominación' : 'nominaciones'}`)
    .replace(/(\d+) wins? & (\d+) nominations?(?: total)?/gi, (_, w, nom) => `${w} ${Number(w) === 1 ? 'premio' : 'premios'} y ${nom} ${Number(nom) === 1 ? 'nominación' : 'nominaciones'}`)
    .replace(/(\d+) wins?(?: total)?/gi, (_, w) => `${w} ${Number(w) === 1 ? 'premio' : 'premios'}`)
    .replace(/(\d+) nominations?(?: total)?/gi, (_, nom) => `${nom} ${Number(nom) === 1 ? 'nominación' : 'nominaciones'}`)
    .replace(/\bWon\b/gi, 'Ganó')
    .replace(/\bNominated for\b/gi, 'Nominada a');
  return s;
}

function formatMoney(amount: number): string {
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(2)}B USD`;
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M USD`;
  return `$${amount.toLocaleString('en-US')} USD`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  let rtScore: number | null = null;
  let imdbRating: string | null = null;
  try {
    const q = (req.query || {}) as Record<string, string | string[]>;
    const id = String(Array.isArray(q.id) ? q.id[0] : q.id || '').trim();
    const mediaType = String(Array.isArray(q.mediaType) ? q.mediaType[0] : q.mediaType || 'movie') === 'tv' ? 'tv' : 'movie';
    const TMDB_KEY = (process.env.TMDB_API_KEY || '').trim();
    const OMDB_KEY = (process.env.OMDB_API_KEY || '').trim();
    const forceRt = String(q.forceRt || '').trim() === '1' || String(q.forceRt || '').trim() === 'true';
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
const sb = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
    const YOUTUBE_API_KEY = (process.env.YOUTUBE_API_KEY || '').trim();

    res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');

    if (!TMDB_KEY || !id) {
    return res.status(200).json({
        runtime: null,
        certification: null,
        director: null,
        cast: [],
        genres: [],
        awards: null,
        trivia: [],
        trailerUrl: null,
        youtubeFree: null,
        rtScore: null,
        imdbRating: null,
      });
    }

    const rawRegion = String(Array.isArray((req as any)?.query?.region) ? (req as any).query.region[0] : (req as any)?.query?.region ?? 'MX').trim().toUpperCase();
    const activeRegion: 'MX' | 'US' | 'ES' = rawRegion === 'US' || rawRegion === 'ES' ? rawRegion : 'MX';
    const append = mediaType === 'movie'
      ? 'credits,release_dates,watch/providers,external_ids,videos'
      : 'credits,content_ratings,watch/providers,external_ids,videos';
    const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}?api_key=${encodeURIComponent(TMDB_KEY)}&language=es-MX&append_to_response=${append}`;

    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) {
      return res.status(200).json({
        runtime: null,
        certification: null,
        director: null,
        cast: [],
        genres: [],
        awards: null,
        trivia: [],
        youtubeFree: null,
      });
    }

    const data = await r.json();

    // Duracion
    let runtimeLabel: string | null = null;
    if (mediaType === 'movie') {
      const mins = Number(data?.runtime) || 0;
      if (mins > 0) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        runtimeLabel = h > 0 ? `${h}h ${m}m (${mins} min)` : `${mins} min`;
      }
    } else {
      const seasons = Number(data?.number_of_seasons) || 0;
      const epTime = Array.isArray(data?.episode_run_time) && data.episode_run_time[0] ? Number(data.episode_run_time[0]) : 0;
      if (seasons > 0) {
        runtimeLabel = `${seasons} ${seasons === 1 ? 'temporada' : 'temporadas'}${epTime > 0 ? ` · ~${epTime} min/ep` : ''}`;
      }
    }

    // Clasificacion por edad (MX primero, luego US)
    let certification: string | null = null;
    if (mediaType === 'movie') {
      const results = Array.isArray(data?.release_dates?.results) ? data.release_dates.results : [];
      const pickCert = (iso: string) => {
        const entry = results.find((x: any) => x?.iso_3166_1 === iso);
        const rel = Array.isArray(entry?.release_dates)
          ? entry.release_dates.find((d: any) => typeof d?.certification === 'string' && d.certification.trim().length > 0)
          : null;
        return rel?.certification?.trim() || null;
      };
      certification = pickCert(activeRegion) || pickCert('MX') || pickCert('US');
    } else {
      const results = Array.isArray(data?.content_ratings?.results) ? data.content_ratings.results : [];
      const pref = results.find((x: any) => x?.iso_3166_1 === activeRegion)?.rating?.trim();
      const mx = results.find((x: any) => x?.iso_3166_1 === 'MX')?.rating?.trim();
      const us = results.find((x: any) => x?.iso_3166_1 === 'US')?.rating?.trim();
      certification = pref || mx || us || null;
    }

    // Director / Creador
    let director: string | null = null;
    if (mediaType === 'movie') {
      const crew = Array.isArray(data?.credits?.crew) ? data.credits.crew : [];
      const directors = crew.filter((c: any) => c?.job === 'Director').map((c: any) => c.name).filter(Boolean);
      if (directors.length > 0) director = directors.slice(0, 2).join(', ');
    } else {
      const creators = Array.isArray(data?.created_by) ? data.created_by.map((c: any) => c.name).filter(Boolean) : [];
      if (creators.length > 0) {
        director = creators.slice(0, 2).join(', ');
      } else {
        const crew = Array.isArray(data?.credits?.crew) ? data.credits.crew : [];
        const dir = crew.find((c: any) => c?.job === 'Director' || c?.job === 'Executive Producer');
        if (dir?.name) director = dir.name;
      }
    }

    const cast = Array.isArray(data?.credits?.cast)
      ? data.credits.cast.slice(0, 4).map((a: any) => a?.name).filter(Boolean)
      : [];

    // Generos
    const genres = Array.isArray(data?.genres)
      ? data.genres.map((g: any) => String(g?.name || '').trim()).filter(Boolean)
      : [];

    // Premios y BoxOffice desde rt_cache / OMDb (si hay imdb_id y OMDB_API_KEY)
    let awards: string | null = null;
    let boxOffice: string | null = null;
    const imdbId = String(data?.external_ids?.imdb_id || '').trim();
    let cachedEntry: any = null;

    if (sb && imdbId) {
      try {
        const { data: cRow } = await sb
          .from('rt_cache')
          .select('rt_score, imdb_rating, awards, updated_at')
          .eq('imdb_id', imdbId)
          .maybeSingle();
        if (cRow) {
          cachedEntry = cRow;
          if (cachedEntry.rt_score !== null && Number(cachedEntry.rt_score) > 0) rtScore = Number(cachedEntry.rt_score);
          if (cachedEntry.imdb_rating && cachedEntry.imdb_rating !== 'N/A') imdbRating = String(cachedEntry.imdb_rating);
        }
      } catch {}
    }

    const nowMs = Date.now();
    const ageDays = cachedEntry?.updated_at
      ? (nowMs - new Date(cachedEntry.updated_at).getTime()) / (1000 * 60 * 60 * 24)
      : Infinity;
    const hasFreshRealRt = cachedEntry && cachedEntry.rt_score !== null && ageDays < 90;
    const hasFreshEmpty = cachedEntry && cachedEntry.rt_score === null && ageDays < 14;

    if (cachedEntry?.awards) {
      awards = translateAwardsToSpanish(String(cachedEntry.awards));
    }

    if (OMDB_KEY && imdbId && (forceRt || (!hasFreshRealRt && !hasFreshEmpty))) {
      try {
        const omdbRes = await fetch(`https://www.omdbapi.com/?i=${encodeURIComponent(imdbId)}${typeof mediaType !== 'undefined' && mediaType === 'tv' ? '&type=series' : ''}&apikey=${encodeURIComponent(OMDB_KEY)}`);
        if (forceRt) res.setHeader('Cache-Control', 'no-store');
        if (omdbRes.ok) {
          const omdb = await omdbRes.json();
          if (omdb?.Response === 'True') {
            const rawAwards = String(omdb.Awards || '').trim();
            if (rawAwards && rawAwards !== 'N/A') awards = translateAwardsToSpanish(rawAwards);
            const rawBo = String(omdb.BoxOffice || '').trim();
            const rtHit = (omdb.Ratings || []).find((r: any) => r.Source === 'Rotten Tomatoes');
            if (rtHit?.Value) {
              const parsed = parseInt(String(rtHit.Value).replace('%', ''), 10);
              if (Number.isFinite(parsed) && parsed > 0) rtScore = parsed;
            }
            if (omdb.imdbRating && omdb.imdbRating !== 'N/A') imdbRating = String(omdb.imdbRating);
            if (rawBo && rawBo !== 'N/A') boxOffice = rawBo;

            if (sb) {
              const rtEntry = (omdb.Ratings || []).find((r: any) => r.Source === 'Rotten Tomatoes');
              let parsedRt: number | null = null;
              if (rtEntry?.Value) {
                const n = parseInt(String(rtEntry.Value).replace('%', ''), 10);
                if (!Number.isNaN(n) && n >= 0 && n <= 100) parsedRt = n;
              }
              await sb.from('rt_cache').upsert({
                imdb_id: imdbId,
                rt_score: parsedRt,
                imdb_rating: omdb.imdbRating && omdb.imdbRating !== 'N/A' ? String(omdb.imdbRating) : null,
                awards: rawAwards && rawAwards !== 'N/A' ? rawAwards : null,
                updated_at: new Date().toISOString(),
              });
            }
          }
        }
      } catch {}
    }

    // Curiosidades reales de produccion
    const trivia: string[] = [];
    const tagline = String(data?.tagline || '').trim();
    if (tagline) trivia.push(`Lema oficial: "${tagline}"`);

    const countries = Array.isArray(data?.production_countries)
      ? data.production_countries.map((c: any) => String(c?.name || '').trim()).filter(Boolean)
      : [];
    if (countries.length > 0) trivia.push(`País de origen: ${countries.slice(0, 3).join(', ')}`);

    const budget = Number(data?.budget) || 0;
    const revenue = Number(data?.revenue) || 0;
    if (mediaType === 'movie') {
      if (budget > 0 && revenue > 0) {
        const mult = (revenue / budget).toFixed(1);
        trivia.push(`Presupuesto: ${formatMoney(budget)} · Taquilla mundial: ${formatMoney(revenue)} (${mult}× su costo).`);
      } else if (budget > 0) {
        trivia.push(`Presupuesto estimado: ${formatMoney(budget)}.`);
      } else if (revenue > 0) {
        trivia.push(`Recaudación mundial: ${formatMoney(revenue)}.`);
      } else if (boxOffice) {
        trivia.push(`Taquilla registrada (US/CA): ${boxOffice}.`);
      }
    }

    const titleEs = String(data?.title || data?.name || '').trim();
    const titleOrig = String(data?.original_title || data?.original_name || '').trim();
    if (titleOrig && titleEs && titleOrig.toLowerCase() !== titleEs.toLowerCase()) {
      trivia.push(`Título original: "${titleOrig}".`);
    }

    // Deteccion de pelicula completa gratis en YouTube
    let youtubeFree: YoutubeFullMatch | null = null;
    const releaseYear = String(data?.release_date || data?.first_air_date || '').slice(0, 4);

    if (YOUTUBE_API_KEY && mediaType === 'movie' && (titleEs || titleOrig)) {
      const queries = [
        `${titleEs} pelicula completa`,
        titleOrig && titleOrig.toLowerCase() !== titleEs.toLowerCase() ? `${titleOrig} full movie` : '',
        `${titleEs} ${releaseYear} completa`,
      ].filter(Boolean);

      const bannedTerms = [
        'trailer', 'tráiler', 'teaser', 'resumen', 'lo resumimos', 'review', 'reseña',
        'explicada', 'ending explained', 'escena', 'scene', 'clip', 'soundtrack', 'ost',
        'reaction', 'reaccion', 'analisis', 'análisis', 'top 10', 'critica', 'crítica'
      ];

      const keyWordsEs = normalizeWords(titleEs);
      const keyWordsOrig = normalizeWords(titleOrig);

      for (const qText of queries) {
        const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=long&videoEmbeddable=true&maxResults=8&q=${encodeURIComponent(qText)}&key=${encodeURIComponent(YOUTUBE_API_KEY)}`;
        const ytRes = await fetch(ytUrl, { headers: { Accept: 'application/json' } });
        if (!ytRes.ok) continue;
        const ytJson = await ytRes.json();
        const items = Array.isArray(ytJson?.items) ? ytJson.items : [];

        for (const it of items) {
          const videoId = String(it?.id?.videoId || '').trim();
          if (!videoId) continue;
          const rawVideoTitle = String(it?.snippet?.title || '');
          const normVideoTitle = rawVideoTitle
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '');

          if (bannedTerms.some((bt) => normVideoTitle.includes(bt))) continue;

          const videoWords = normalizeWords(rawVideoTitle);
          const matchEs = keyWordsEs.length > 0 && keyWordsEs.every((w) => videoWords.includes(w));
          const matchOrig = keyWordsOrig.length > 0 && keyWordsOrig.every((w) => videoWords.includes(w));

          if (matchEs || matchOrig) {
            youtubeFree = {
              videoId,
              title: rawVideoTitle,
              channelTitle: String(it?.snippet?.channelTitle || 'YouTube'),
              url: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
              source: 'youtube_api',
            };
            break;
          }
        }

        if (youtubeFree) break;
      }
    }

    if (!youtubeFree) {
      const wpResults = data?.['watch/providers']?.results || {};
      for (const region of ['MX', 'ES', 'US']) {
        const regionData = wpResults[region];
        if (!regionData) continue;
        const freeList = [
          ...(Array.isArray(regionData.free) ? regionData.free : []),
          ...(Array.isArray(regionData.ads) ? regionData.ads : []),
        ];
        const ytProv = freeList.find(
          (p: any) => [192, 235].includes(Number(p?.provider_id)) || String(p?.provider_name || '').toLowerCase().includes('youtube')
        );
        if (ytProv) {
          youtubeFree = {
            videoId: '',
            title: `${titleEs || titleOrig} (YouTube ${region})`,
            channelTitle: String(ytProv.provider_name || 'YouTube Free'),
            url: String(regionData.link || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${titleEs || titleOrig} pelicula completa`)}&sp=EgIYAg%253D%253D`),
            source: 'tmdb_provider',
          };
          break;
        }
      }
    }
    // Proveedores en Mexico (watch/providers)
    const wpResults = data?.['watch/providers']?.results || {};
    const mxRegion = wpResults[activeRegion] || wpResults['MX'] || {};
    const mapProvNames = (arr: any) =>
      Array.isArray(arr)
        ? Array.from(new Set(arr.map((p: any) => String(p?.provider_name || '').trim()).filter(Boolean)))
        : [];
    const mxProviders = {
      free: Array.from(new Set([...mapProvNames(mxRegion.free), ...mapProvNames(mxRegion.ads)])),
      flatrate: mapProvNames(mxRegion.flatrate),
      rent: Array.from(new Set([...mapProvNames(mxRegion.rent), ...mapProvNames(mxRegion.buy)])),
    };

    return res.status(200).json({
      providers: mxProviders,
      runtime: runtimeLabel,
      certification,
      director,
      cast,
      genres,
      awards,
      trivia,
      trailerUrl: (() => {
        const rawVideos = Array.isArray(data?.videos?.results) ? data.videos.results : [];
        const ytTrailers = rawVideos.filter(
          (v: any) => String(v?.site || '').toLowerCase() === 'youtube' && String(v?.type || '') === 'Trailer' && String(v?.key || '').trim().length > 0
        );
        ytTrailers.sort((a: any, b: any) => {
          const offA = a?.official ? 1 : 0;
          const offB = b?.official ? 1 : 0;
          if (offB !== offA) return offB - offA;
          const esA = String(a?.iso_639_1 || '').toLowerCase() === 'es' ? 1 : 0;
          const esB = String(b?.iso_639_1 || '').toLowerCase() === 'es' ? 1 : 0;
          return esB - esA;
        });
        const best = ytTrailers[0];
        return best ? `https://www.youtube.com/watch?v=${encodeURIComponent(String(best.key).trim())}` : null;
      })(),
      youtubeFree,
      title: data?.title || data?.name || null,
      name: data?.name || data?.title || null,
      release_date: data?.release_date || null,
      first_air_date: data?.first_air_date || null,
      poster_path: data?.poster_path || null,
      mediaType,
      tv_type: mediaType === 'tv' ? (data?.type || null) : null,
      in_production: mediaType === 'tv' ? Boolean(data?.in_production) : null,
      series_status: mediaType === 'tv'
        ? (() => {
            const st = String(data?.status || '').trim();
            const tp = String(data?.type || '').trim();
            if (['Ended', 'Canceled'].includes(st)) return 'Finalizada';
            if (tp === 'Miniseries' || st === 'Miniseries') return 'Serie limitada';
            if (data?.in_production === true || ['Returning Series', 'In Production'].includes(st)) return 'Continúa';
            return st || null;
          })()
        : null,
      number_of_seasons: mediaType === 'tv' ? (Number(data?.number_of_seasons) || null) : null,
      current_season: mediaType === 'tv'
        ? (Number(data?.last_episode_to_air?.season_number || data?.next_episode_to_air?.season_number) || null)
        : null,
      rtScore,
      imdbRating,
    });
  } catch {
    return res.status(200).json({
      runtime: null,
      certification: null,
      director: null,
      cast: [],
      genres: [],
      awards: null,
      trivia: [],
      trailerUrl: null,
      youtubeFree: null,
    });
  }
}