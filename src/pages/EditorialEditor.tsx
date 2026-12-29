import { useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  ARTICLE_TEMPLATES,
  ARTICLE_TYPE_LABELS,
  ArticleLink,
  ArticleRegion,
  ArticleType,
} from '../types/editorial';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function EditorialEditor() {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [type, setType] = useState<ArticleType>('review');
  const [region, setRegion] = useState<ArticleRegion>('MX');
  const [excerpt, setExcerpt] = useState('');
  const [rating, setRating] = useState('');
  const [tmdbIds, setTmdbIds] = useState('');
  const [draft, setDraft] = useState(true);
  const [body, setBody] = useState(ARTICLE_TEMPLATES.review);

  const [links, setLinks] = useState<ArticleLink[]>([]);
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkKind, setLinkKind] = useState<ArticleLink['kind']>('ficha');
  const [copied, setCopied] = useState(false);

  const [publishing, setPublishing] = useState(false);
  const [publishMessage, setPublishMessage] = useState<string | null>(null);
  const [publishError, setPublishError] = useState(false);

  const finalSlug = slug.trim() || slugify(title) || 'nuevo-articulo';
  const today = new Date().toISOString().slice(0, 10);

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
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };

      if (supabase) {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
      }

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
      <h1 className="text-2xl font-bold">Editor Editorial — CineStream</h1>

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
            <span className="text-sm text-zinc-400">Calificación (0–10)</span>
            <input
              type="number"
              min="0"
              max="10"
              step="0.5"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2"
            />
          </label>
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

      <label className="flex flex-col gap-1">
        <span className="text-sm text-zinc-400">Contenido (Markdown)</span>
        <textarea
          rows={14}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          className="bg-zinc-900 border border-zinc-700 rounded px-3 py-2 font-mono text-sm"
        />
      </label>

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
