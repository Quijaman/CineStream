export type ArticleType = 'review' | 'list' | 'guide' | 'radar' | 'essay';

export type ArticleRegion = 'MX' | 'US' | 'ES' | 'GLOBAL';

export interface ArticleLink {
  label: string;
  url: string;
  kind: 'ficha' | 'streaming' | 'affiliate' | 'external';
}

export interface ArticleFrontmatter {
  title: string;
  slug: string;
  type: ArticleType;
  region: ArticleRegion;
  category: string;
  date: string;
  excerpt: string;
  rating?: number;
  tmdbIds?: number[];
  links: ArticleLink[];
  draft: boolean;
}

export const ARTICLE_TYPE_LABELS: Record<ArticleType, string> = {
  review: 'Reseña',
  list: 'Lista curada',
  guide: 'Guía de streaming',
  radar: 'Radar / Estrenos',
  essay: 'Opinión / Ensayo',
};

export const ARTICLE_TEMPLATES: Record<ArticleType, string> = {
  review: `## De qué trata (sin spoilers)

Escribe aquí tu contexto inicial.

## Lo mejor

* Punto 1
* Punto 2

## Lo que no funcionó

* Punto 1

## Veredicto

Conclusión final y para quién sí vale la pena.`,
  list: `## Por qué armamos esta lista

Introducción breve sobre el criterio de selección.

### 1. Título de la película o serie
Por qué vale la pena verla y dónde está disponible.

### 2. Título de la película o serie
Comentario propio y qué esperar.`,
  guide: `## Contexto rápido

Qué problema resuelve esta guía (ej. planes, subtítulos, catálogo por país).

## Opciones disponibles

* **Opción 1:** ventajas y desventajas.
* **Opción 2:** ventajas y desventajas.

## Recomendación

Cuál conviene más según el tipo de usuario.`,
  radar: `## Qué está pasando

Resumen del estreno o movimiento de catálogo.

## Por qué seguirlo de cerca

Contexto, elenco, director o expectativas.`,
  essay: `## Tesis

La idea principal del artículo.

## Desarrollo

Análisis propio con referencias y ejemplos.

## Cierre

Reflexión final.`,
};
