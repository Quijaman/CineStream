import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

if (fs.existsSync('.env.local')) {
  for (const line of fs.readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m && !process.env[m[1].trim()]) {
      process.env[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
const OMDB_KEY = process.env.OMDB_API_KEY;
const LIMIT = Number(process.argv[2] || 60);

if (!SUPABASE_URL || !SUPABASE_KEY || !OMDB_KEY) {
  console.error('Faltan SUPABASE_URL, SUPABASE_KEY u OMDB_API_KEY en .env.local');
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);
const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

const { data: rows, error } = await sb
  .from('rt_cache')
  .select('imdb_id, updated_at')
  .is('rt_score', null)
  .lt('updated_at', twoDaysAgo)
  .order('updated_at', { ascending: true })
  .limit(LIMIT);

if (error) {
  console.error('Error leyendo rt_cache:', error.message);
  process.exit(1);
}

console.log(`Revisando ${rows.length} títulos sin RT...`);
let updated = 0;

for (const row of rows) {
  try {
    const res = await fetch(`https://www.omdbapi.com/?i=${encodeURIComponent(row.imdb_id)}&apikey=${encodeURIComponent(OMDB_KEY)}`);
    if (!res.ok) continue;
    const omdb = await res.json();
    if (omdb?.Response !== 'True') continue;

    const rtEntry = (omdb.Ratings || []).find((r) => r.Source === 'Rotten Tomatoes');
    let parsedRt = null;
    if (rtEntry?.Value) {
      const p = parseInt(String(rtEntry.Value).replace('%', ''), 10);
      if (Number.isFinite(p) && p > 0) parsedRt = p;
    }

    await sb.from('rt_cache').upsert({
      imdb_id: row.imdb_id,
      rt_score: parsedRt,
      imdb_rating: omdb.imdbRating && omdb.imdbRating !== 'N/A' ? String(omdb.imdbRating) : null,
      awards: omdb.Awards && omdb.Awards !== 'N/A' ? String(omdb.Awards) : null,
      updated_at: new Date().toISOString(),
    });

    if (parsedRt !== null) {
      updated++;
      console.log(`OK ${row.imdb_id} -> RT ${parsedRt}%`);
    }
  } catch (e) {
    console.warn(`Error en ${row.imdb_id}:`, e.message);
  }
}

console.log(`Listo. ${updated} títulos obtuvieron RT.`);
