import type { VercelRequest, VercelResponse } from '@vercel/node';

interface YoutubeFullMatch {
  videoId: string;
  title: string;
  channelTitle: string;
  url: string;
  source: 'youtube_api' | 'tmdb_provider';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const q = (req.query || {}) as Record<string, string | string[]>;
    const id = String(Array.isArray(q.id) ? q.id[0] : q.id || '').trim();
    const mediaType = String(Array.isArray(q.mediaType) ? q.mediaType[0] : q.mediaType || 'movie') === 'tv' ? 'tv' : 'movie';
    const TMDB_KEY = process.env.TMDB_API_KEY;
    const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

    res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400');

    if (!TMDB_KEY || !id) {
      return res.status(200).json({ runtime: null, certification: null, director: null, cast: [], youtubeFree: null });
    }

    const append = mediaType === 'movie'
      ? 'credits,release_dates,watch/providers'
      : 'credits,content_ratings,watch/providers';
    const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}?api_key=${encodeURIComponent(TMDB_KEY)}&language=es-MX&append_to_response=${append}`;

    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) {
      return res.status(200).json({ runtime: null, certification: null, director: null, cast: [], youtubeFree: null });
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

    // Clasificacion por edad (prioriza MX, luego US)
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
      certification = pickCert('MX') || pickCert('US');
    } else {
      const results = Array.isArray(data?.content_ratings?.results) ? data.content_ratings.results : [];
      const mx = results.find((x: any) => x?.iso_3166_1 === 'MX')?.rating?.trim();
      const us = results.find((x: any) => x?.iso_3166_1 === 'US')?.rating?.trim();
      certification = mx || us || null;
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

    // Deteccion de pelicula completa gratis en YouTube
    let youtubeFree: YoutubeFullMatch | null = null;
    const titleEs = String(data?.title || data?.name || '').trim();
    const titleOrig = String(data?.original_title || data?.original_name || '').trim();
    const releaseYear = String(data?.release_date || data?.first_air_date || '').slice(0, 4);

    // 1. Verificar TMDB Watch Providers (YouTube / YouTube Free en MX o US)
    const wpResults = data?.['watch/providers']?.results || {};
    for (const region of ['MX', 'US']) {
      const regionData = wpResults[region];
      if (!regionData) continue;
      const freeList = [
        ...(Array.isArray(regionData.free) ? regionData.free : []),
        ...(Array.isArray(regionData.ads) ? regionData.ads : []),
      ];
      const ytProv = freeList.find((p: any) => [192, 235].includes(Number(p?.provider_id)) || String(p?.provider_name || '').toLowerCase().includes('youtube'));
      if (ytProv) {
        youtubeFree = {
          videoId: '',
          title: `${titleEs || titleOrig} (Disponible en YouTube ${region === 'MX' ? 'México' : 'US'})`,
          channelTitle: String(ytProv.provider_name || 'YouTube Free'),
          url: String(regionData.link || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${titleEs || titleOrig} ${releaseYear} pelicula completa`)}&sp=EgIYAg%253D%253D`),
          source: 'tmdb_provider',
        };
        break;
      }
    }

    // 2. Si esta configurada YOUTUBE_API_KEY, buscar video largo (>20 min) verificado en YouTube Data API v3
    if (YOUTUBE_API_KEY && mediaType === 'movie' && (titleEs || titleOrig)) {
      const queries = [
        `"${titleEs}" ${releaseYear} pelicula completa`,
        titleOrig && titleOrig.toLowerCase() !== titleEs.toLowerCase() ? `"${titleOrig}" ${releaseYear} full movie` : '',
      ].filter(Boolean);

      const bannedWords = ['trailer', 'tráiler', 'resumen', 'review', 'reseña', 'explicada', 'ending explained', 'escena', 'scene', 'clip', 'soundtrack', 'ost'];

      for (const qText of queries) {
        const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=long&videoEmbeddable=true&maxResults=6&q=${encodeURIComponent(qText)}&key=${encodeURIComponent(YOUTUBE_API_KEY)}`;
        const ytRes = await fetch(ytUrl, { headers: { Accept: 'application/json' } });
        if (!ytRes.ok) continue;
        const ytJson = await ytRes.json();
        const items = Array.isArray(ytJson?.items) ? ytJson.items : [];

        const match = items.find((it: any) => {
          const vTitle = String(it?.snippet?.title || '').toLowerCase();
          const normEs = titleEs.toLowerCase();
          const normOrig = titleOrig.toLowerCase();
          const hasTitle = (normEs && vTitle.includes(normEs)) || (normOrig && vTitle.includes(normOrig));
          if (!hasTitle) return false;
          if (bannedWords.some((bw) => vTitle.includes(bw))) return false;
          return vTitle.includes('completa') || vTitle.includes('full movie') || vTitle.includes('español') || vTitle.includes('subtitulada');
        });

        if (match?.id?.videoId) {
          youtubeFree = {
            videoId: String(match.id.videoId),
            title: String(match.snippet?.title || titleEs),
            channelTitle: String(match.snippet?.channelTitle || 'YouTube'),
            url: `https://www.youtube.com/watch?v=${encodeURIComponent(match.id.videoId)}`,
            source: 'youtube_api',
          };
          break;
        }
      }
    }

    return res.status(200).json({
      runtime: runtimeLabel,
      certification,
      director,
      cast,
      youtubeFree,
    });
  } catch {
    return res.status(200).json({ runtime: null, certification: null, director: null, cast: [], youtubeFree: null });
  }
}