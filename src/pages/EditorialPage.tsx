import { useMemo, useState, type ReactNode } from 'react';
import { getAllArticles } from '../lib/editorial';
import { ARTICLE_TYPE_LABELS, ArticleType } from '../types/editorial';

interface EditorialPageProps {
  activeSlug?: string | null;
  onSelectSlug: (slug: string | null) => void;
  onOpenEditor?: () => void;
}

const FILTER_TYPES: Array<'all' | ArticleType> = [
  'all',
  'review',
  'list',
  'guide',
  'radar',
  'essay',
];

function renderInline(text: string): ReactNode[] {
  const tokens = text.split(
    /(!\[[^\]]*\]\([^)]+\)|\[[^\]]+\]\([^)]+\)|\*\*[^*]+\*\*|\*[^*]+\*)/g
  );

  return tokens.map((token, idx) => {
    const imgMatch = token.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      return (
        <img
          key={idx}
          src={imgMatch[2]}
          alt={imgMatch[1]}
          loading="lazy"
          className="my-4 w-full rounded-xl border border-white/10 object-cover max-h-[460px]"
        />
      );
    }

    const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (linkMatch) {
      const url = linkMatch[2];
      const isInternal = url.includes('cinestream.com.mx/ficha/');
      return (
        <a
          key={idx}
          href={url}
          target={isInternal ? undefined : '_blank'}
          rel={isInternal ? undefined : 'noopener noreferrer'}
          className={
            isInternal
              ? 'inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-400/30 px-2.5 py-0.5 font-medium text-amber-300 hover:bg-amber-500/25 transition'
              : 'text-amber-400 underline underline-offset-2 hover:text-amber-300'
          }
        >
          {linkMatch[1]}
          <span className="text-xs opacity-75">↗</span>
        </a>
      );
    }

    if (token.startsWith('**') && token.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {token.slice(2, -2)}
        </strong>
      );
    }

    if (token.startsWith('*') && token.endsWith('*')) {
      return (
        <em key={idx} className="italic text-zinc-200">
          {token.slice(1, -1)}
        </em>
      );
    }

    return token;
  });
}

function MarkdownBody({ content }: { content: string }) {
  const blocks = content.split(/\r?\n\r?\n+/);

  return (
    <div className="space-y-5 text-zinc-200 leading-relaxed text-[15px] sm:text-base">
      {blocks.map((rawBlock, i) => {
        const block = rawBlock.trim();
        if (!block) return null;

        if (block.startsWith('### ')) {
          return (
            <h3 key={i} className="text-lg font-semibold text-amber-300 pt-2">
              {renderInline(block.slice(4))}
            </h3>
          );
        }
        if (block.startsWith('## ')) {
          return (
            <h2
              key={i}
              className="text-xl sm:text-2xl font-bold text-white pt-4 border-b border-white/10 pb-1.5"
            >
              {renderInline(block.slice(3))}
            </h2>
          );
        }
        if (block.startsWith('# ')) {
          return (
            <h2 key={i} className="text-2xl sm:text-3xl font-bold text-white pt-4">
              {renderInline(block.slice(2))}
            </h2>
          );
        }

        if (block.startsWith('> ')) {
          return (
            <blockquote
              key={i}
              className="border-l-4 border-amber-500/70 bg-zinc-900/60 px-4 py-3 rounded-r-xl italic text-zinc-300"
            >
              {renderInline(block.replace(/^>\s?/gm, ''))}
            </blockquote>
          );
        }

        const lines = block.split(/\r?\n/);
        const isList = lines.every((l) => /^[-*]\s+/.test(l.trim()));
        if (isList) {
          return (
            <ul key={i} className="list-disc pl-6 space-y-1.5 text-zinc-200">
              {lines.map((line, li) => (
                <li key={li}>{renderInline(line.trim().replace(/^[-*]\s+/, ''))}</li>
              ))}
            </ul>
          );
        }

        return (
          <p key={i} className="whitespace-pre-line">
            {renderInline(block)}
          </p>
        );
      })}
    </div>
  );
}

export default function EditorialPage({
  activeSlug,
  onSelectSlug,
  onOpenEditor,
}: EditorialPageProps) {
  const [selectedType, setSelectedType] = useState<'all' | ArticleType>('all');

  const articles = useMemo(() => getAllArticles(false), []);

  const activeArticle = useMemo(() => {
    if (!activeSlug) return null;
    return articles.find((a) => a.slug === activeSlug) ?? null;
  }, [activeSlug, articles]);

  const filteredArticles = useMemo(() => {
    if (selectedType === 'all') return articles;
    return articles.filter((a) => a.type === selectedType);
  }, [articles, selectedType]);

  if (activeArticle) {
    return (
      <article className="max-w-3xl mx-auto px-4 sm:px-6 pt-24 pb-16 text-zinc-100 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <button
            type="button"
            onClick={() => onSelectSlug(null)}
            className="text-sm font-medium text-amber-400 hover:text-amber-300"
          >
            ← Volver a Editorial
          </button>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
            <span className="px-2.5 py-1 rounded-full bg-zinc-900 border border-white/10 text-amber-300">
              {ARTICLE_TYPE_LABELS[activeArticle.type] ?? activeArticle.category}
            </span>
            <span>{activeArticle.region}</span>
            {activeArticle.date && <span>• {activeArticle.date}</span>}
            {typeof activeArticle.rating === 'number' && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                ★ {activeArticle.rating}/10
              </span>
            )}
          </div>
        </div>

        <header className="space-y-3">
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            {activeArticle.title}
          </h1>
          {activeArticle.excerpt && (
            <p className="text-lg text-zinc-300 leading-relaxed italic">
              {activeArticle.excerpt}
            </p>
          )}
        </header>

        <div className="rounded-2xl bg-zinc-900/70 border border-white/10 p-6 sm:p-8 shadow-xl">
          <MarkdownBody content={activeArticle.body} />
        </div>

        {activeArticle.links && activeArticle.links.length > 0 && (
          <section className="rounded-2xl bg-zinc-900/60 border border-white/10 p-5 space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
              Enlaces relacionados
            </h3>
            <div className="flex flex-wrap gap-2.5">
              {activeArticle.links.map((link, idx) => (
                <a
                  key={`${link.url}-${idx}`}
                  href={link.url}
                  target={link.kind === 'ficha' ? undefined : '_blank'}
                  rel={link.kind === 'ficha' ? undefined : 'noopener noreferrer'}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition"
                >
                  {link.label} <span>↗</span>
                </a>
              ))}
            </div>
          </section>
        )}
      </article>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-24 pb-16 text-zinc-100 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-1.5">
          <p className="text-xs uppercase tracking-[0.2em] text-amber-400 font-semibold">
            Revista CineStream
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Editorial
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 max-w-2xl">
            Reseñas originales, listas curadas, guías de streaming y radar de estrenos.
          </p>
        </div>

        {onOpenEditor && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-sm font-semibold transition"
          >
            Abrir editor
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTER_TYPES.map((key) => {
          const active = selectedType === key;
          const label = key === 'all' ? 'Todos' : ARTICLE_TYPE_LABELS[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedType(key)}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition ${
                active
                  ? 'bg-amber-500 text-zinc-950 border-amber-400'
                  : 'bg-zinc-900/80 text-zinc-300 border-white/10 hover:border-white/25 hover:text-white'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {filteredArticles.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-10 text-center space-y-2">
          <p className="text-base font-medium text-zinc-200">
            Todavía no hay artículos publicados en esta categoría.
          </p>
          <p className="text-sm text-zinc-400">
            Revisa en <code className="text-amber-300">/admin/editor</code> que el artículo tenga{' '}
            <code className="text-amber-300">draft: false</code> y que el deploy de Vercel haya terminado.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredArticles.map((article) => (
            <button
              key={article.slug}
              type="button"
              onClick={() => onSelectSlug(article.slug)}
              className="text-left group rounded-2xl border border-white/10 bg-zinc-900/75 hover:bg-zinc-900 hover:border-amber-400/40 p-5 flex flex-col justify-between gap-4 transition"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-amber-300">
                    {ARTICLE_TYPE_LABELS[article.type] ?? article.category}
                  </span>
                  <span>{article.region}</span>
                </div>
                <h2 className="text-lg font-semibold text-white group-hover:text-amber-300 transition line-clamp-2">
                  {article.title}
                </h2>
                {article.excerpt && (
                  <p className="text-sm text-zinc-400 line-clamp-3 leading-relaxed">
                    {article.excerpt}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-500 pt-2 border-t border-white/5">
                <span>{article.date || 'Sin fecha'}</span>
                <span className="text-amber-400 group-hover:translate-x-0.5 transition">
                  Leer →
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
