import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const q = (req.query || {}) as Record<string, string | string[]>;
    const id = String(Array.isArray(q.id) ? q.id[0] : q.id || '').trim();
    const mediaType = String(Array.isArray(q.mediaType) ? q.mediaType[0] : q.mediaType || 'movie') === 'tv' ? 'tv' : 'movie';
    const TMDB_KEY = process.env.TMDB_API_KEY;

    res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400');

    if (!TMDB_KEY || !id) {
      return res.status(200).json({ runtime: null, certification: null, director: null, cast: [] });
    }

    const append = mediaType === 'movie' ? 'credits,release_dates' : 'credits,content_ratings';
    const url = `https://api.themoviedb.org/3/${mediaType}/${encodeURIComponent(id)}?api_key=${encodeURIComponent(TMDB_KEY)}&language=es-MX&append_to_response=${append}`;

    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) {
      return res.status(200).json({ runtime: null, certification: null, director: null, cast: [] });
    }

    const data = await r.json();

    // Duracion (minutos en peliculas; temporadas / duracion de episodio en series)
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

    // Director (o creador en series)
    let director: string | null = null;
    if (mediaType === 'movie') {
      const crew = Array.isArray(data?.credits?.crew) ? data.credits.crew : [];
      const directors = crew.filter((c: any) => c?.job === 'Director').map((c: any) => c.name).filter(Boolean);
      if (directors.length > 0) {
        director = directors.slice(0, 2).join(', ');
      }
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

    return res.status(200).json({
      runtime: runtimeLabel,
      certification,
      director,
      cast,
    });
  } catch {
    return res.status(200).json({ runtime: null, certification: null, director: null, cast: [] });
  }
}