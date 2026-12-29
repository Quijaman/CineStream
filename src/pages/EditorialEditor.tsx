import { useRef, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  ARTICLE_TEMPLATES,
  ARTICLE_TYPE_LABELS,
  ArticleLink,
  ArticleRegion,
  ArticleType,
} from '../types/editorial';

interface RemoteArticle {
  slug: string;
  path: string;
  sha: string;
  title: string;
  draft: boolean;
  date: string;
  raw: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseFrontmatterToForm(raw: string, fallbackSlug: string) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return {
      title: fallbackSlug,
      slug: fallbackSlug,
      type: 'review' as ArticleType,
      region: 'MX' as ArticleRegion,
      excerpt: '',
      rating: '',
      tmdbIds: '',
      draft: false,
      body: raw,
    };
  }

  const fm = match[1];
  const unescape = (v: string) => v.replace(/\\"/g, '"');
  const title = unescape(fm.match(/^title:\s*"(.*)"$/m)?.[1] || fallbackSlug);
  const slug = fm.match(/^slug:\s*"?([^"\r\n]+)"?$/m)?.[1] || fallbackSlug;
  const rawType = fm.match(/^type:\s*"?([^"\r\n]+)"?$/m)?.[1] || 'review';
  const type: ArticleType =
    rawType in ARTICLE_TEMPLATES ? (rawType as ArticleType) : 'review';
  const rawRegion = fm.match(/^region:\s*"?([^"\r\n]+)"?$/m)?.[1] || 'MX';
  const region: ArticleRegion = (['MX', 'US', 'ES', 'GLOBAL'] as const).includes(
    rawRegion as ArticleRegion
  )
    ? (rawRegion as ArticleRegion)
    : 'MX';
  const excerpt = unescape(fm.match(/^excerpt:\s*"(.*)"$/m)?.[1] || '');
  const rating = fm.match(/^rating:\s*([0-9.]+)/m)?.[1] || '';
  const tmdbMatch = fm.match(/^tmdbIds:\s*\[([^\]]*)\]/m)?.[1] || '';
  const draft = /^draft:\s*true\s*$/m.test(fm);

  return {
    title,
    slug,
    type,
    region,
    excerpt,
    rating,
    tmdbIds: tmdbMatch.trim(),
    draft,
    body: match[2],
  };
}

export default function EditorialEditor() {
const RATING_STEPS = ['1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5'] as const;
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState<ArticleType>('review');
  const [region, setRegion] = useState<ArticleRegion>('MX');
  const [excerpt, setExcerpt] = useState('');
  const [rating, setRating] = useState('');
  const [tmdbIds, setTmdbIds] = useState('');
  const [draft, setDraft] = useState(true);
  const [body, setBody] = useState(ARTICLE_TEMPLATES.review);
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [editorTab, setEditorTab] = useState<'write' | 'preview'>('write');
  const [layoutMode, setLayoutMode] = useState<'tabs' | 'split'>('split');
  const [fetchingTmdb, setFetchingTmdb] = useState(false);

  const applyFormat = (
    prefix: string,
    suffix = '',
    placeholder = 'texto',
    blockMode = false
  ) => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${blockMode ? '\n\n' : ''}${prefix}${placeholder}${suffix}`);
      return;
    }

    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const needsGap = blockMode && start > 0 && !body.slice(0, start).endsWith('\n\n');
    const insertion = `${needsGap ? '\n\n' : ''}${prefix}${selected}${suffix}`;
    const next = `${body.slice(0, start)}${insertion}${body.slice(end)}`;

    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + insertion.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const [links, setLinks] = useState<ArticleLink[]>([]);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkKind, setLinkKind] = useState<ArticleLink['kind']>('ficha');
  const [copied, setCopied] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [fetchingTmdb, setFetchingTmdb] = useState(false);
  const [publishMessage, setPublishMessage] = useState<string | null>(null);
  const [publishError, setPublishError] = useState(false);

  const [articles, setArticles] = useState<RemoteArticle[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [deletingSlug, setDeletingSlug] = useState<string | null>(null);

  const finalSlug = slug.trim() || slugify(title) || 'nuevo-articulo';
  const today = new Date().toISOString().slice(0, 10);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
    }
    return headers;
  };

  const loadArticles = async () => {
    setLoadingList(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/editorial-manage', { headers });
      const data = await res.json();
      if (res.ok && Array.isArray(data.articles)) {
        setArticles(data.articles);
      }
    } catch {
      // Silencioso si falla en carga inicial; se puede reintentar con Actualizar
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadArticles();
  }, []);

  const handleTypeChange = (nextType: ArticleType) => {
    setType(nextType);
    setBody(ARTICLE_TEMPLATES[nextType]);
  };

  const handleAddLink = () => {
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    setLinks((prev) => [
      ...prev,
      { label: linkLabel.trim(), url: linkUrl.trim(), kind: linkKind },
    ]);
    setLinkLabel('');
    setLinkUrl('');
  };

  const handleRemoveLink = (index: number) => {
    setLinks((prev) => prev.filter((_, i) => i !== index));
  };

  const insertLinkInBody = (link: ArticleLink) => {
    setBody((prev) => `${prev}\n\n[${link.label}](${link.url})`);
  };

  const handleEditArticle = (item: RemoteArticle) => {
    const parsed = parseFrontmatterToForm(item.raw, item.slug);
    setTitle(parsed.title);
    setSlug(parsed.slug);
    setType(parsed.type);
    setRegion(parsed.region);
    setExcerpt(parsed.excerpt);
    setRating(parsed.rating);
    setTmdbIds(parsed.tmdbIds);
    setDraft(parsed.draft);
    setBody(parsed.body);
    setLinks([]);
    setPublishError(false);
    setPublishMessage(`Editando "${parsed.slug}". Guarda con "Publicar en GitHub" para sobrescribir.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteArticle = async (item: RemoteArticle) => {
    const ok = window.confirm(
      `¿Eliminar "${item.title}" (${item.path}) de GitHub? Esta acción dispara un redeploy en Vercel.`
    );
    if (!ok) return;

    setDeletingSlug(item.slug);
    setPublishMessage(null);
    setPublishError(false);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/editorial-manage', {
        method: 'DELETE',
        headers,
        body: JSON.stringify({ slug: item.slug, sha: item.sha }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPublishError(true);
        setPublishMessage(`Error al eliminar: ${data.error || 'No se pudo eliminar.'}`);
      } else {
        setPublishError(false);
        setPublishMessage(`Eliminado ${item.path} en GitHub. Vercel actualizará el sitio.`);
        setArticles((prev) => prev.filter((a) => a.slug !== item.slug));
      }
    } catch {
      setPublishError(true);
      setPublishMessage('Error de red al eliminar el artículo.');
    } finally {
      setDeletingSlug(null);
    }
  };

  const markdown = useMemo(() => {
    const parsedIds = tmdbIds
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => !Number.isNaN(n));

    const linksYaml =
      links.length > 0
        ? `links:\n${links
            .map(
              (l) =>
                `  - label: "${l.label.replace(/"/g, '\\"')}"\n    url: "${l.url}"\n    kind: "${l.kind}"`
            )
            .join('\n')}`
        : 'links: []';

    const ratingLine =
      type === 'review' && rating.trim() ? `rating: ${Number(rating)}\n` : '';
    const tmdbLine =
      parsedIds.length > 0 ? `tmdbIds: [${parsedIds.join(', ')}]\n` : '';

    return `---
title: "${title.replace(/"/g, '\\"')}"
slug: "${finalSlug}"
type: "${type}"
region: "${region}"
category: "${ARTICLE_TYPE_LABELS[type]}"
date: "${today}"
excerpt: "${excerpt.replace(/"/g, '\\"')}"
${ratingLine}${tmdbLine}${linksYaml}
draft: ${draft}
---

${body}
`;
  }, [title, finalSlug, type, region, today, excerpt, rating, tmdbIds, links, draft, body]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(markdown);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${finalSlug}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const autofillTmdbFicha = async () => {
    const id = tmdbIds.split(/[\s,]+/).map((x) => x.trim()).find((x) => /^\d+$/.test(x));
    if (!id) {
      setPublishError(true);
      setPublishMessage('Ingresa primero un ID numérico de TMDB.');
      return;
    }
    setFetchingTmdb(true);
    setPublishError(false);
    try {
      const res = await fetch('/api/details?id=' + encodeURIComponent(id) + '&mediaType=movie&region=' + encodeURIComponent(region || 'MX'));
      if (!res.ok) throw new Error('No se pudo consultar TMDB');
      const data = await res.json();
      const fetchedTitle = typeof data?.title === 'string' ? data.title.trim() : '';
      if (fetchedTitle && !title.trim()) setTitle(fetchedTitle);
      const href = '/ficha/movie-' + id;
      const label = fetchedTitle || ("Ficha TMDB " + id);
      setLinks((prev) => (prev.some((l) => l.url === href) ? prev : [...prev, { label, url: href, kind: "ficha" }]));
      setPublishMessage('Ficha vinculada: ' + label);
    } catch (e) {
      setPublishError(true);
      setPublishMessage(e instanceof Error ? e.message : 'Error consultando TMDB');
    } finally {
      setFetchingTmdb(false);
    }
  };

  const handlePublishToGitHub = async () => {
    if (!title.trim()) {
      setPublishError(true);
      setPublishMessage('Escribe un título antes de publicar.');
      return;
    }

    setPublishing(true);
    setPublishMessage(null);
    setPublishError(false);

    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/editorial-publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          slug: finalSlug,
          markdown,
          message: `Editorial: ${draft ? 'borrador' : 'publicar'} ${finalSlug}`,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setPublishError(true);
        setPublishMessage(`Error: ${data.error || 'No se pudo publicar.'}`);
      } else {
        setPublishError(false);
        setPublishMessage(
          `${data.updated ? 'Actualizado' : 'Publicado'} en GitHub (${data.path}). Vercel disparará el deploy en unos segundos.`
        );
        loadArticles();
      }
    } catch {
      setPublishError(true);
      setPublishMessage('Error de red al conectar con /api/editorial-publish.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6 text-zinc-100 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Editor Editorial — CineStream</h1>
        <button
          type="button"
          onClick={loadArticles}
          disabled={loadingList}
          className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-sm"
        >
          {loadingList ? 'Cargando...' : 'Actualizar lista GitHub'}
        </button>
      </div>

      <section className="bg-zinc-900/60 border border-zinc-800 rounded p-4 space-y-3">
        <h2 className="font-semibold">Artículos en GitHub (`content/articles/`)</h2>
        {articles.length === 0 ? (
          <p className="text-sm text-zinc-400">
            {loadingList ? 'Cargando artículos...' : 'No hay artículos listados o aún no cargan.'}
          </p>
        ) : (
          <ul className="divide-y divide-zinc-800">
            {articles.map((item) => (
              <li
                key={item.path}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div>
                  <span className="font-medium text-zinc-100">{item.title}</span>{' '}
                  <span className="text-zinc-400">({item.slug})</span>
                  {item.draft && (
                    <span className="ml-2 text-xs px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                      Borrador
                    </span>
                  )}
                  {item.date && (
                    <span className="ml-2 text-xs text-zinc-500">{item.date}</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleEditArticle(item)}
                    className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-500 text-xs font-medium"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={deletingSlug === item.slug}
                    onClick={() => handleDeleteArticle(item)}
                    className="px-3 py-1 rounded bg-red-700 hover:bg-red-600 disabled:opacity-50 text-xs font-medium"
                  >
                    {deletingSlug === item.slug ? 'Eliminando...' : 'Eliminar'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-400">Tipo de artículo</span>
          <select
            value={type}
            onChange={(e) => handleTypeChange(e.target.value as ArticleType)}
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
          >
            {Object.entries(ARTICLE_TYPE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-400">Región</span>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value as ArticleRegion)}
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
          >
            <option value="MX">MX</option>
            <option value="US">US</option>
            <option value="ES">ES</option>
            <option value="GLOBAL">GLOBAL</option>
          </select>
        </label>

        <label className="flex flex-col gap-1 md:col-span-2">
          <span className="text-sm text-zinc-400">Título</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. 7 películas de terror psicológico escondidas en Prime Video MX"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-400">Slug (opcional)</span>
          <input
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder={finalSlug}
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-sm text-zinc-400">IDs de TMDB (separados por coma)</span>
          <input
            type="text"
            value={tmdbIds}
            onChange={(e) => setTmdbIds(e.target.value)}
            placeholder="Ej. 550, 157336"
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
          />
        </label>

        {type === 'review' && (
          <label className="flex flex-col gap-1">
            <span className="text-sm text-zinc-400">Calificación (1–5, de 0.5 en 0.5)</span>
            <select value={String(rating)} onChange={(e) => setRating(e.target.value)} className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 text-sm text-zinc-100"><option value="1">1 ★</option><option value="1.5">1.5 ★</option><option value="2">2 ★</option><option value="2.5">2.5 ★</option><option value="3">3 ★</option><option value="3.5">3.5 ★</option><option value="4">4 ★</option><option value="4.5">4.5 ★</option><option value="5">5 ★</option></select></label>
        )}

        <label className="flex flex-col gap-1 md:col-span-2">
          <span className="text-sm text-zinc-400">Resumen / Excerpt (para SEO y cards)</span>
          <textarea
            rows={2}
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
          />
        </label>
      </div>

      <section className="bg-zinc-900/60 border border-zinc-800 rounded p-4 space-y-3">
        <h2 className="font-semibold">Enlaces (fichas, streaming, afiliados)</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            placeholder="Texto del enlace"
            className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2"
          />
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2 md:col-span-2"
          />
          <select
            value={linkKind}
            onChange={(e) => setLinkKind(e.target.value as ArticleLink['kind'])}
            className="bg-zinc-950 border border-zinc-700 rounded px-3 py-2"
          >
            <option value="ficha">Ficha CineStream</option>
            <option value="streaming">Streaming</option>
            <option value="affiliate">Afiliado (Amazon)</option>
            <option value="external">Externo</option>
          </select>
        </div>
        <button
          type="button"
          onClick={handleAddLink}
          className="px-4 py-2 rounded bg-blue-600 hover:bg-blue-500 text-sm font-medium"
        >
          Agregar enlace
        </button>

        {links.length > 0 && (
          <ul className="space-y-2 pt-2">
            {links.map((l, idx) => (
              <li
                key={`${l.url}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-2 bg-zinc-950 border border-zinc-800 rounded px-3 py-2 text-sm"
              >
                <span>
                  <strong className="text-blue-400">[{l.kind}]</strong> {l.label} —{' '}
                  <span className="text-zinc-400">{l.url}</span>
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => insertLinkInBody(l)}
                    className="text-xs px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700"
                  >
                    Insertar en texto
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveLink(idx)}
                    className="text-xs px-2 py-1 rounded bg-red-900/60 hover:bg-red-800"
                  >
                    Quitar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-zinc-400">Contenido (Markdown)</span>
          <div className="inline-flex rounded-lg border border-zinc-700 bg-zinc-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setEditorTab('write')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                editorTab === 'write'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Escribir
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('preview')}
              className={`px-3 py-1 rounded-md font-medium transition ${
                editorTab === 'preview'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Vista previa
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/80 p-2 text-xs">
          <button type="button" onClick={() => { setEditorTab('write'); applyFormat('## ', '', 'Subtítulo', true); }} className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-semibold">H2</button>
          <button type="button" onClick={() => { setEditorTab('write'); applyFormat('**', '**', 'negrita'); }} className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-bold">B</button>
          <button type="button" onClick={() => { setEditorTab('write'); applyFormat('*', '*', 'cursiva'); }} className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 italic">I</button>
          <button type="button" onClick={() => { setEditorTab('write'); applyFormat('- ', '', 'Elemento de lista', true); }} className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100">Lista</button>
          <button type="button" onClick={() => { setEditorTab('write'); applyFormat('> ', '', 'Cita destacada', true); }} className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100">Cita</button>
          <button
            type="button"
            onClick={() => {
              const url = window.prompt('URL de la imagen (https://...)') || 'https://';
              const alt = window.prompt('Texto alternativo') || 'Imagen';
              setEditorTab('write');
              applyFormat(`![${alt}](${url})`, '', '', true);
            }}
            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-amber-300"
          >
            + Imagen
          </button>
          <button
            type="button"
            onClick={() => {
              const firstFicha = links.find((l) => l.kind === 'ficha' || l.url.includes('/ficha/'));
              const label = firstFicha?.label || title || 'Ver ficha';
              const url = firstFicha?.url || 'https://www.cinestream.com.mx/ficha/movie-';
              setEditorTab('write');
              applyFormat(`[${label}](${url})`, '', '', true);
            }}
            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-amber-300"
          >
            + Ficha
          </button>
        </div>

        {editorTab === 'write' ? (
          <textarea
            ref={bodyTextareaRef}
            rows={14}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 font-mono text-sm text-zinc-100 focus:outline-none focus:border-amber-400"
          />
        ) : (
          <div className="min-h-[340px] rounded-xl border border-zinc-700 bg-zinc-900/80 p-5 space-y-3 text-sm text-zinc-200 whitespace-pre-line leading-relaxed">
            {body.trim() ? body : 'Sin contenido para previsualizar.'}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft}
            onChange={(e) => setDraft(e.target.checked)}
          />
          Guardar como borrador (`draft: true`)
        </label>

        <button
          type="button"
          onClick={handleCopy}
          className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-sm font-medium"
        >
          {copied ? 'Copiado' : 'Copiar Markdown'}
        </button>

        <button
          type="button"
          onClick={handleDownload}
          className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-500 text-sm font-medium"
        >
          Descargar {finalSlug}.md
        </button>

        <button
          type="button"
          disabled={publishing}
          onClick={handlePublishToGitHub}
          className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-sm font-semibold text-zinc-950"
        >
          {publishing ? 'Publicando...' : 'Publicar en GitHub'}
        </button>
      </div>

      {publishMessage && (
        <p
          className={`text-sm rounded px-3 py-2 border ${
            publishError
              ? 'bg-red-950/60 border-red-800 text-red-200'
              : 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
          }`}
        >
          {publishMessage}
        </p>
      )}
    </div>
  );
}
