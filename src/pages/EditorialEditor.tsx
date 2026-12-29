import { useRef, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {

  ARTICLE_TEMPLATES,
  ARTICLE_TYPE_LABELS,
  ArticleLink,
  ArticleRegion,
  ArticleType,
} from '../types/editorial';

const EDITORIAL_AUTOSAVE_KEY = 'cinestream_editorial_autosave_v1';
const RATING_STEPS = ["1", "1.5", "2", "2.5", "3", "3.5", "4", "4.5", "5"] as const;

function sanitizeEditorBody(raw: string): string {
  return raw
    .replace(/^>\s*$/gm, "")
    .replace(/^#{1,6}\s*$/gm, "")
    .replace(/Escribe aquí tu contexto inicial\.?/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function WysiwygPreview({ markdown, isLight }: { markdown: string; isLight: boolean }) {
  const clean = sanitizeEditorBody(markdown);
  const blocks = clean ? clean.split(/\n{2,}/) : [];
  if (blocks.length === 0) {
    return <p className="text-sm opacity-70">Escribe o inserta un bloque para ver la vista previa.</p>;
  }
  return (
    <div className={isLight ? "space-y-4 text-zinc-800 leading-relaxed" : "space-y-4 text-zinc-200 leading-relaxed"}>
      {blocks.map((block, idx) => {
        const t = block.trim();
        if (!t || /^#{1,6}$/.test(t) || t === ">") return null;
        if (t.startsWith("### ")) return <h3 key={idx} className={isLight ? "text-lg font-semibold text-amber-800 pt-2" : "text-lg font-semibold text-amber-300 pt-2"}>{t.slice(4).replace(/\*\*/g, "")}</h3>;
        if (t.startsWith("## ")) return <h2 key={idx} className={isLight ? "text-xl font-bold text-zinc-950 border-b border-zinc-200 pb-1 pt-3" : "text-xl font-bold text-white border-b border-zinc-800 pb-1 pt-3"}>{t.slice(3).replace(/\*\*/g, "")}</h2>;
        if (t.startsWith("# ")) return <h1 key={idx} className={isLight ? "text-2xl font-bold text-zinc-950 pt-2" : "text-2xl font-bold text-white pt-2"}>{t.slice(2).replace(/\*\*/g, "")}</h1>;
        if (t.startsWith("> ")) return <blockquote key={idx} className={isLight ? "border-l-4 border-amber-600 bg-amber-50 px-4 py-2.5 rounded-r-lg italic text-zinc-800" : "border-l-4 border-amber-400 bg-zinc-800/80 px-4 py-2.5 rounded-r-lg italic text-zinc-100"}>{t.slice(2).replace(/\*\*/g, "")}</blockquote>;
        const lines = t.split("\n");
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return <ul key={idx} className="list-disc pl-6 space-y-1">{lines.map((l, i) => <li key={i}>{l.trim().replace(/^[-*]\s+/, "")}</li>)}</ul>;
        }
        const imgMatch = t.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
if (imgMatch) {
  return <figure key={idx} className="space-y-1.5"><img src={imgMatch[2]} alt={imgMatch[1] || "Imagen editorial"} className="w-full max-h-96 object-cover rounded-xl border border-white/10" />{imgMatch[1] && <figcaption className="text-xs opacity-70">{imgMatch[1]}</figcaption>}</figure>;
}
return <p key={idx}>{t}</p>;
      })}
    </div>
  );
}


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
  const theme = (typeof document !== 'undefined' && document.documentElement.classList.contains('light') ? 'light' : 'dark') as 'light' | 'dark';
  const onClose: (() => void) | undefined = undefined;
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
  const [studioMode, setStudioMode] = useState<'split' | 'write' | 'preview'>('split');
  const [fetchingTmdb, setFetchingTmdb] = useState(false);
  const [showImageModal, setShowImageModal] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");
  const [autosaveNotice, setAutosaveNotice] = useState<string | null>(null);
  const [tmdbPreview, setTmdbPreview] = useState<{ title?: string; poster?: string | null; backdrop?: string | null } | null>(null);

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

  const handleTmdbAutofill = async () => {
    const id = tmdbIds.split(/[\s,]+/).map((x) => x.trim()).find((x) => /^\d+$/.test(x));
    if (!id) {
      setPublishError(true);
      setPublishMessage("Ingresa un ID numérico de TMDB primero.");
      return;
    }
    setFetchingTmdb(true);
    setPublishError(false);
    try {
      const res = await fetch("/api/details?id=" + encodeURIComponent(id) + "&mediaType=movie&region=" + encodeURIComponent(region || "MX"));
      if (!res.ok) throw new Error("No se pudo consultar TMDB");
      const data = await res.json();
      const fetchedTitle = typeof data?.title === "string" ? data.title.trim() : "";
      if (fetchedTitle && !title.trim()) setTitle(fetchedTitle);
      setTmdbPreview({
        title: fetchedTitle || ("TMDB #" + id),
        poster: data?.poster_path ? "https://image.tmdb.org/t/p/w342" + data.poster_path : null,
        backdrop: data?.backdrop_path ? "https://image.tmdb.org/t/p/w780" + data.backdrop_path : null,
      });
      const href = "/ficha/movie-" + id;
      const label = fetchedTitle || ("Ficha TMDB " + id);
      setLinks((prev) => (prev.some((l) => l.url === href) ? prev : [...prev, { label, url: href, kind: "ficha" }]));
      setPublishMessage("Ficha vinculada: " + label);
    } catch (err) {
      setPublishError(true);
      setPublishMessage(err instanceof Error ? err.message : "Error al consultar TMDB");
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

  const insertMarkdown = (prefix: string, blockMode = false, placeholder = "") => {
    const el = bodyTextareaRef.current;
    if (!el) {
      setBody((prev) => prev + (blockMode ? "\n\n" : "") + prefix + placeholder);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const selected = body.slice(start, end) || placeholder;
    const sep = blockMode && start > 0 && !body.slice(0, start).endsWith("\n\n") ? "\n\n" : "";
    const next = body.slice(0, start) + sep + prefix + selected + body.slice(end);
    setBody(next);
  };

  const isLight = theme === 'light';
  const wordCount = useMemo(() => {
    const clean = sanitizeEditorBody(body);
    return clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  }, [body]);
  const readMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const hasPlaceholders = /Escribe aquí tu contexto inicial|^>\s*$|^#{1,6}\s*$/m.test(body);

  const shellCls = isLight
    ? 'min-h-screen bg-[#f6f5f2] text-zinc-900 pt-24 pb-16 px-4 sm:px-6'
    : 'min-h-screen bg-[#09090b] text-zinc-100 pt-24 pb-16 px-4 sm:px-6';
  const panelCls = isLight
    ? 'rounded-2xl bg-white border border-zinc-200 shadow-sm p-5 space-y-4'
    : 'rounded-2xl bg-zinc-900/85 border border-white/10 shadow-xl p-5 space-y-4';
  const inputCls = isLight
    ? 'w-full rounded-xl bg-zinc-50 border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:outline-none focus:border-amber-600'
    : 'w-full rounded-xl bg-zinc-950/80 border border-white/15 px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-amber-400';

  // Restaurar borrador local al montar (si no se está editando un artículo específico)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(EDITORIAL_AUTOSAVE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        title?: string; slug?: string; type?: ArticleType; region?: ArticleRegion;
        excerpt?: string; rating?: string; tmdbIds?: string; draft?: boolean;
        body?: string; links?: ArticleLink[]; updatedAt?: number;
      };
      if (!saved || (!saved.title && !saved.body)) return;
      if (typeof saved.title === "string") setTitle(saved.title);
      if (typeof saved.slug === "string") setSlug(saved.slug);
      if (saved.type) setType(saved.type);
      if (saved.region) setRegion(saved.region);
      if (typeof saved.excerpt === "string") setExcerpt(saved.excerpt);
      if (typeof saved.rating === "string") setRating(saved.rating);
      if (typeof saved.tmdbIds === "string") setTmdbIds(saved.tmdbIds);
      if (typeof saved.draft === "boolean") setDraft(saved.draft);
      if (typeof saved.body === "string" && saved.body.trim()) setBody(saved.body);
      if (Array.isArray(saved.links)) setLinks(saved.links);
      setAutosaveNotice("Borrador local restaurado");
    } catch {}
  }, []);

  // Autoguardado local + respaldo al ocultar/cambiar de ventana
  useEffect(() => {
    const persist = () => {
      try {
        localStorage.setItem(EDITORIAL_AUTOSAVE_KEY, JSON.stringify({
          title, slug, type, region, excerpt, rating, tmdbIds, draft, body, links,
          updatedAt: Date.now(),
        }));
        setAutosaveNotice("Guardado local");
      } catch {}
    };
    const timer = window.setTimeout(persist, 600);
    const onVisibility = () => { if (document.visibilityState === "hidden") persist(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [title, slug, type, region, excerpt, rating, tmdbIds, draft, body, links]);

  const clearLocalDraft = () => {
    try { localStorage.removeItem(EDITORIAL_AUTOSAVE_KEY); } catch {}
    setAutosaveNotice("Borrador local limpiado");
  };
  return (
    <div className={shellCls}>
      <div className="max-w-7xl mx-auto space-y-6">
        <header className={panelCls}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-500">
                Estudio Editorial WYSIWYG
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {title.trim() || 'Nuevo artículo editorial'}
              </h1>
              <p className="text-xs opacity-75">
                {wordCount} palabras · ~{readMinutes} min de lectura ·{' '}
                <span className={draft ? 'text-amber-500 font-semibold' : 'text-emerald-500 font-semibold'}>
                  {draft ? 'Borrador (draft: true)' : 'Listo para publicar'}
                {autosaveNotice && <span className="ml-2 text-emerald-400">· {autosaveNotice}</span>}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(['split', 'write', 'preview'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => {
                    setStudioMode(mode);
                    if (mode === 'preview') setEditorTab('preview');
                    if (mode === 'write') setEditorTab('write');
                  }}
                  className={
                    studioMode === mode
                      ? 'px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-400 text-zinc-950'
                      : isLight
                        ? 'px-3 py-1.5 rounded-xl text-xs font-medium bg-zinc-100 text-zinc-700 border border-zinc-300'
                        : 'px-3 py-1.5 rounded-xl text-xs font-medium bg-zinc-800 text-zinc-200 border border-white/10'
                  }
                >
                  {mode === 'split' ? 'Dividido' : mode === 'write' ? 'Escribir' : 'Vista previa'}
                </button>
              ))}
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-500/40"
                >
                  Cerrar
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-white/10 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft}
                onChange={(e) => setDraft(e.target.checked)}
                className="rounded accent-amber-400"
              />
              <span>Guardar como borrador (draft: true)</span>
            </label>
            <button
              type="button"
              onClick={() => setBody((prev) => sanitizeEditorBody(prev))}
              className="px-3 py-1.5 rounded-lg bg-zinc-800 text-amber-300 border border-zinc-700 hover:bg-zinc-700"
            >
              Limpiar Markdown
            </button>
            <button
              type="button"
              onClick={() => { navigator.clipboard?.writeText(body); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-500"
            >
              {copied ? 'Copiado ✓' : 'Copiar Markdown'}
            </button>
            <button
              type="button"
              disabled={publishing}
              onClick={handlePublishToGitHub}
              className="px-4 py-1.5 rounded-lg bg-amber-400 text-zinc-950 font-semibold hover:bg-amber-300 disabled:opacity-50"
            >
              {publishing ? 'Publicando...' : 'Publicar en GitHub'}
            </button>
          </div>

          {publishMessage && (
            <div
              className={
                publishError
                  ? 'rounded-xl px-4 py-2.5 text-sm bg-rose-500/15 border border-rose-500/40 text-rose-300'
                  : 'rounded-xl px-4 py-2.5 text-sm bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
              }
            >
              {publishMessage}
            </div>
          )}
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 space-y-5">
            <section className={panelCls}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-400">
                Ficha y metadatos
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs opacity-75 mb-1">Tipo</label>
                  <select
                    value={type}
                    onChange={(e) => handleTypeChange(e.target.value as ArticleType)}
                    className={inputCls}
                  >
                    {Object.entries(ARTICLE_TYPE_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs opacity-75 mb-1">Región</label>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value as ArticleRegion)}
                    className={inputCls}
                  >
                    <option value="MX">MX</option>
                    <option value="GLOBAL">GLOBAL</option>
                    <option value="US">US</option>
                    <option value="ES">ES</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs opacity-75 mb-1">Título</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Cliff Booth"
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs opacity-75 mb-1">Slug</label>
                  <div className="flex gap-1.5">
  <input
    value={slug}
    onChange={(e) => setSlug(e.target.value)}
    onBlur={(e) => setSlug(slugify(e.target.value))}
    placeholder="obsesion-mx"
    className={inputCls}
  />
  <button
    type="button"
    onClick={() => setSlug(slugify(title))}
    title="Generar slug desde el título"
    className="px-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-amber-300 border border-white/10 text-xs font-semibold shrink-0"
  >
    Auto
  </button>
</div>
                </div>
                <div>
                  <label className="block text-xs opacity-75 mb-1">IDs TMDB</label>
                  <div className="flex gap-1.5">
                    <input
                      value={tmdbIds}
                      onChange={(e) => setTmdbIds(e.target.value)}
                      placeholder="1457866"
                      className={inputCls}
                    />
                    <button
                      type="button"
                      disabled={fetchingTmdb}
                      onClick={handleTmdbAutofill}
                      className="px-2.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 text-xs font-semibold shrink-0 hover:bg-amber-500/30"
                    >
                      {fetchingTmdb ? '...' : 'Fetch'}
                    </button>
                  </div>
                </div>
              </div>

              {type === 'review' && (
                <div className="space-y-2">
                  <label className="block text-xs opacity-75">Calificación (1–5, de 0.5 en 0.5)</label>
                  <select
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Sin calificación</option>
                    {RATING_STEPS.map((step) => (
                      <option key={step} value={step}>
                        {step} ★
                      </option>
                    ))}
                  </select>
                  <div className="flex flex-wrap gap-1">
                    {RATING_STEPS.map((step) => (
                      <button
                        key={step}
                        type="button"
                        onClick={() => setRating(step)}
                        className={
                          rating === step
                            ? 'px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-400 text-zinc-950'
                            : 'px-2 py-0.5 rounded text-[11px] bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                        }
                      >
                        {step}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs opacity-75 mb-1">Resumen / Excerpt</label>
                <textarea
                  rows={2}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Resumen corto para cards y SEO"
                  className={inputCls}
                />
              </div>

              {tmdbPreview && (
                <div className="rounded-xl overflow-hidden border border-white/10 bg-zinc-950/60">
                  {tmdbPreview.backdrop && (
                    <img
                      src={tmdbPreview.backdrop}
                      alt={tmdbPreview.title || 'Backdrop TMDB'}
                      className="h-28 w-full object-cover"
                    />
                  )}
                  <div className="p-3 flex items-center gap-3">
                    {tmdbPreview.poster && (
                      <img
                        src={tmdbPreview.poster}
                        alt={tmdbPreview.title || 'Poster TMDB'}
                        className="w-10 h-14 rounded object-cover shrink-0"
                      />
                    )}
                    <div className="text-xs">
                      <p className="font-semibold text-amber-300">{tmdbPreview.title}</p>
                      <p className="opacity-70">Vinculado automáticamente a enlaces</p>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className={panelCls}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-400">
                Enlaces vinculados
              </h2>
              <div className="space-y-2">
                <input
                  value={linkLabel}
                  onChange={(e) => setLinkLabel(e.target.value)}
                  placeholder="Texto del enlace"
                  className={inputCls}
                />
                <div className="flex gap-2">
                  <input
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder="https://... o /ficha/movie-..."
                    className={inputCls}
                  />
                  <select
                    value={linkKind}
                    onChange={(e) => setLinkKind(e.target.value as ArticleLink['kind'])}
                    className="rounded-xl bg-zinc-950/80 border border-white/15 px-2 text-xs"
                  >
                    <option value="ficha">Ficha</option>
                    <option value="streaming">Streaming</option>
                    <option value="affiliate">Afiliado</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleAddLink}
                  className="w-full py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
                >
                  + Agregar enlace
                </button>
              </div>

              {links.length > 0 && (
                <ul className="space-y-1.5 pt-2 border-t border-white/10 text-xs">
                  {links.map((lnk, idx) => (
                    <li key={lnk.url + idx} className="flex items-center justify-between gap-2 bg-zinc-950/50 rounded-lg px-3 py-2">
                      <span className="truncate font-medium">{lnk.label}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button type="button" onClick={() => insertLinkInBody(lnk)} className="text-amber-300 hover:underline">
                          Insertar
                        </button>
                        <button type="button" onClick={() => handleRemoveLink(idx)} className="text-rose-400 hover:underline">
                          Quitar
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={panelCls}>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-amber-400">
                  Artículos en repo
                </h2>
                <button
                  type="button"
                  onClick={loadArticles}
                  className="text-xs text-amber-300 hover:underline"
                >
                  {loadingList ? 'Cargando...' : 'Actualizar'}
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                {articles.map((item) => (
                  <div
                    key={item.path}
                    className="rounded-xl border border-white/10 bg-zinc-950/50 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{item.title || item.slug}</p>
                      <p className="opacity-65">{item.draft ? 'Borrador' : 'Publicado'} · {item.date}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => handleEditArticle(item)} className="text-amber-300 hover:underline">
                        Editar
                      </button>
                      <button
                        type="button"
                        disabled={deletingSlug === item.slug}
                        onClick={() => handleDeleteArticle(item)}
                        className="text-rose-400 hover:underline disabled:opacity-50"
                      >
                        Borrar
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </aside>

          <main className="lg:col-span-8 space-y-5">
            <section className={panelCls}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <button type="button" onClick={() => insertMarkdown('## ', false, 'Título de sección')} className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700">H2</button>
                  <button type="button" onClick={() => insertMarkdown('**', false, 'texto')} className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 font-bold">B</button>
                  <button type="button" onClick={() => insertMarkdown('*', false, 'texto')} className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 italic">I</button>
                  <button type="button" onClick={() => insertMarkdown('- Elemento', true)} className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700">Lista</button>
                  <button type="button" onClick={() => insertMarkdown('> Cita destacada', true)} className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700">Cita</button>
                  <button type="button" onClick={() => insertMarkdown('## Veredicto\n**Ideal para:** ...', true)} className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30">+ Veredicto</button>
                  <button type="button" onClick={() => { setImageUrl(tmdbPreview?.backdrop || tmdbPreview?.poster || ""); setImageAlt(title || tmdbPreview?.title || ""); setShowImageModal(true); }} className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-500/30">+ Imagen</button>
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className={draft ? 'text-amber-400' : 'text-emerald-400'}>
                    {draft ? '● Borrador' : '● Publicable'}
                  </span>
                  {hasPlaceholders && (
                    <span className="text-amber-300">· Tiene placeholders</span>
                  )}
                </div>
              </div>

              {showImageModal && (
  <div className="mb-4 rounded-xl border border-indigo-500/40 bg-zinc-950/90 p-4 space-y-3">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">Insertar imagen en el artículo</span>
      <button type="button" onClick={() => setShowImageModal(false)} className="text-xs opacity-70 hover:opacity-100">Cerrar</button>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://... o /images/..." className={inputCls} />
      <input value={imageAlt} onChange={(e) => setImageAlt(e.target.value)} placeholder="Texto alternativo (alt)" className={inputCls} />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex gap-2 text-xs">
        {tmdbPreview?.backdrop && <button type="button" onClick={() => setImageUrl(tmdbPreview.backdrop!)} className="px-2.5 py-1 rounded bg-zinc-800 text-amber-300">Usar backdrop TMDB</button>}
        {tmdbPreview?.poster && <button type="button" onClick={() => setImageUrl(tmdbPreview.poster!)} className="px-2.5 py-1 rounded bg-zinc-800 text-amber-300">Usar póster TMDB</button>}
      </div>
      <button type="button" onClick={() => { const cleanUrl = imageUrl.trim(); if (!cleanUrl) return; insertMarkdown("![" + (imageAlt.trim() || "Imagen") + "](" + cleanUrl + ")", true); setShowImageModal(false); }} className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold">Insertar en cursor</button>
    </div>
  </div>
)}
<div className={studioMode === 'split' ? 'grid grid-cols-1 xl:grid-cols-2 gap-4' : 'space-y-4'}>
                {(studioMode === 'split' || studioMode === 'write') && (
                  <div className="space-y-2">
                    <div className="text-[11px] uppercase tracking-wider opacity-65">Markdown</div>
                    <textarea
                      ref={bodyTextareaRef}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      rows={24}
                      className={inputCls + ' font-mono leading-relaxed'}
                    />
                  </div>
                )}

                {(studioMode === 'split' || studioMode === 'preview') && (
                  <div className="space-y-2">
                    <div className="text-[11px] uppercase tracking-wider opacity-65">Vista previa WYSIWYG</div>
                    <div
                      className={
                        isLight
                          ? 'rounded-xl border border-zinc-200 bg-zinc-50 p-5 min-h-[32rem] overflow-y-auto'
                          : 'rounded-xl border border-white/10 bg-zinc-950/70 p-5 min-h-[32rem] overflow-y-auto'
                      }
                    >
                      <WysiwygPreview markdown={body} isLight={isLight} />
                    </div>
                  </div>
                )}
              </div>
            </section>
          </main>
        </div>
      </div>
    </div>
  );

}
