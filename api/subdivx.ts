import type { VercelRequest, VercelResponse } from '@vercel/node';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 's-maxage=21600, stale-while-revalidate=43200');
  const { q = '', year = '' } = req.query as Record<string, string>;
  if (!q.trim()) return res.status(400).json({ error: 'Parámetro q requerido' });

  const searchQuery = `${q.trim()} ${year}`.trim();
  const subdivxSearchUrl = `https://www.subdivx.com/index.php?accion=5&masdesc=&oxdown=1&pg=1&buscar=${encodeURIComponent(searchQuery)}`;

  try {
    const response = await fetch('https://www.subdivx.com/inc/ajax.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        'X-Requested-With': 'XMLHttpRequest',
        Referer: 'https://www.subdivx.com/',
      },
      body: new URLSearchParams({
        tabla: 'resultados',
        filtros: '',
        buscar: searchQuery,
        pais: '',
        idusuario: '',
        orden: 'descargas',
        offset: '0',
      }).toString(),
    });

    const data = await response.json();
    const items = Array.isArray(data?.aaData)
      ? data.aaData.slice(0, 8).map((row: any) => ({
          id: row.id,
          title: row.titulo || searchQuery,
          description: (row.descripcion || '').replace(/<[^>]*>?/gm, ''),
          downloads: row.descargas || 0,
          uploader: row.nick || 'Comunidad',
          url: `https://www.subdivx.com/${row.id}`,
        }))
      : [];

    return res.status(200).json({ query: searchQuery, searchUrl: subdivxSearchUrl, results: items });
  } catch {
    return res.status(200).json({ query: searchQuery, searchUrl: subdivxSearchUrl, results: [] });
  }
}
