import { useMemo, useState } from 'react';
import { EditorialArticle, getAllArticles } from '../lib/editorial';
import { ARTICLE_TYPE_LABELS, ArticleLink, ArticleType } from '../types/editorial';

interface EditorialPageProps {
  activeSlug?: string;
  onSelectSlug?: (slug?: string) => void;
  onOpenEditor?: () => void;
}

function linkRel(kind: ArticleLink['kind']): string {
  if (kind === 'affiliate') return 'sponsored nofollow noopener noreferrer';
  if (kind === 'ficha') return 'noopener noreferrer';
  return 'noopener noreferrer';
}

export default function EditorialPage({
  activeSlug,
  onSelectSlug,
  onOpenEditor,
}: EditorialPageProps) {
  const [selectedType, setSelectedType] = useState<'all' | ArticleType>('all');
  const articles = useMemo(() => getAllArticles(false), []);

  const currentArticle: EditorialArticle | undefined = useMemo(() => {
    if (!activeSlug) return undefined;
    return articles.find((a) => a.slug === activeSlug);
  }, [activeSlug, articles]);

  const filteredArticles = useMemo(() => {
    if (selectedType === 'all') return articles;
    return articles.filter((a) => a.type === selectedType);
  }, [articles, selectedType]);

  if (currentArticle) {
    return (
      <article className="max-w-3xl mx-auto p-6 text-zinc-100 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onSelectSlug?.(undefined)}
            className="text-sm text-blue-400 hover:underline"
          >
            ← Volver a Editorial
          </button>
          <span className="text-xs px-2.5 py-1 rounded bg-zinc-800 text-zinc-300">
            {ARTICLE_TYPE_LABELS[currentArticle.type]} · {currentArticle.region}
          </span>
        </div>

        <header className="space-y-2">
          <h1 className="text-3xl font-bold">{currentArticle.title}</h1>
          <p className="text-sm text-zinc-400">
            Publicado el {currentArticle.date}
            {typeof currentArticle.rating === 'number'
              ? ` · Calificación: ${currentArticle.rating}/10`
              : ''}
          </p>
          {currentArticle.excerpt && (
            <p className="text-zinc-300 italic">{currentArticle.excerpt}</p>
          )}
        </header>

        <div className="whitespace-pre-wrap leading-relaxed text-zinc-200 border-t border-zinc-800 pt-6">
          {currentArticle.body}
        </div>

        {currentArticle.links.length > 0 && (
          <section className="bg-zinc-900/70 border border-zinc-800 rounded p-4 space-y-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
              Enlaces recomendados
            </h2>
            <div className="flex flex-wrap gap-2">
              {currentArticle.links.map((link, idx) => (
                <a
                  key={`${link.url}-${idx}`}
                  href={link.url}
                  target="_blank"
                  rel={linkRel(link.kind)}
                  className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-sm text-blue-300"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </section>
        )}
      </article>
    );
  }

  return (
    <section className="max-w-5xl mx-auto p-6 text-zinc-100 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Editorial CineStream</h1>
          <p className="text-sm text-zinc-400">
            Reseñas originales, listas curadas, guías de streaming y radar de estrenos.
          </p>
        </div>
        {onOpenEditor && (
          <button
            type="button"
            onClick={onOpenEditor}
            className="px-3 py-2 rounded bg-zinc-800 hover:bg-zinc-700 text-sm"
          >
            Abrir editor
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSelectedType('all')}
          className={`px-3 py-1.5 rounded text-sm ${
            selectedType === 'all' ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-300'
          }`}
        >
          Todos
        </button>
        {Object.entries(ARTICLE_TYPE_LABELS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSelectedType(key as ArticleType)}
            className={`px-3 py-1.5 rounded text-sm ${
              selectedType === key ? 'bg-blue-600 text-white' : 'bg-zinc-900 text-zinc-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filteredArticles.length === 0 ? (
        <div className="border border-zinc-800 rounded p-8 text-center text-zinc-400 space-y-2">
          <p>Todavía no hay artículos publicados en esta categoría.</p>
          <p className="text-xs">
            Crea tu primer borrador en el editor, descárgalo como <code>.md</code> y guárdalo en{' '}
            <code>content/articles/</code>.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredArticles.map((article) => (
            <button
              key={article.slug}
              type="button"
              onClick={() => onSelectSlug?.(article.slug)}
              className="text-left bg-zinc-900/60 hover:bg-zinc-900 border border-zinc-800 rounded p-5 space-y-2 transition"
            >
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>{ARTICLE_TYPE_LABELS[article.type]}</span>
                <span>
                  {article.region} · {article.date}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-zinc-100">{article.title}</h2>
              <p className="text-sm text-zinc-400 line-clamp-3">{article.excerpt}</p>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
