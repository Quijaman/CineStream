export interface MediaItem {
  id: number;
  imdbId: string | null;
  mediaType: 'movie' | 'tv';
  title: string;
  originalTitle: string;
  year: string;
  releaseDate: string;
  overview: string;
  poster: string | null;
  backdrop: string | null;
  rtScore: number;
  isRealRt: boolean;
  imdbRating: string;
  certifiedFresh: boolean;
  awards: string;
  accessModel: 'free' | 'flatrate' | 'rent' | 'unavailable';
  providers: {
    free: string[];
    flatrate: string[];
    rent: string[];
  };
  rtSearchUrl: string;
}

export interface SubdivxItem {
  id: string;
  title: string;
  description: string;
  downloads: number;
  uploader: string;
  url: string;
}

export interface SocialHighlight {
  source: string;
  author: string;
  upvotes: number;
  headline: string;
  quote: string;
  permalink: string;
}
