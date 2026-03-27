export interface TMDBItem {
  id: number;
  title?: string;
  name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  vote_count: number;
  release_date?: string;
  first_air_date?: string;
  last_air_date?: string;
  media_type?: string;
  genre_ids?: number[];
  popularity: number;
  original_language?: string;
}

export interface MovieDetails extends TMDBItem {
  runtime: number;
  genres: { id: number; name: string }[];
  tagline: string;
  status: string;
  budget: number;
  revenue: number;
  credits: {
    cast: CastMember[];
    crew: CrewMember[];
  };
  videos: {
    results: Video[];
  };
  "watch/providers": {
    results: Record<string, WatchProviderRegion>;
  };
  recommendations: { results: TMDBItem[] };
  similar: { results: TMDBItem[] };
  reviews?: { results: TMDBReview[] };
}

export interface TMDBReview {
  id: string;
  author: string;
  author_details: {
    name: string;
    username: string;
    avatar_path: string | null;
    rating: number | null;
  };
  content: string;
  created_at: string;
  url: string;
}

export interface TVEpisodeStub {
  air_date: string;
  episode_number: number;
  season_number: number;
  name: string;
}

export interface TVDetails extends TMDBItem {
  number_of_seasons: number;
  number_of_episodes: number;
  genres: { id: number; name: string }[];
  tagline: string;
  status: string;
  next_episode_to_air: TVEpisodeStub | null;
  last_episode_to_air: TVEpisodeStub | null;
  episode_run_time: number[];
  credits: {
    cast: CastMember[];
    crew: CrewMember[];
  };
  videos: {
    results: Video[];
  };
  "watch/providers": {
    results: Record<string, WatchProviderRegion>;
  };
  recommendations: { results: TMDBItem[] };
  similar: { results: TMDBItem[] };
  reviews?: { results: TMDBReview[] };
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
  order: number;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
  department: string;
  profile_path: string | null;
}

export interface Video {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
}

export interface WatchProvider {
  logo_path: string;
  provider_id: number;
  provider_name: string;
}

export interface WatchProviderRegion {
  link: string;
  flatrate?: WatchProvider[];
  rent?: WatchProvider[];
  buy?: WatchProvider[];
  ads?: WatchProvider[];
  free?: WatchProvider[];
}

export function getTitle(item: TMDBItem): string {
  return item.title || item.name || "Unknown";
}

export function getYear(item: TMDBItem): string {
  const date = item.release_date || item.first_air_date;
  return date ? date.split("-")[0] : "";
}

export function getMediaType(item: TMDBItem): "movie" | "tv" {
  if (item.media_type === "tv") return "tv";
  if (item.media_type === "movie") return "movie";
  if (item.first_air_date || item.name) return "tv";
  return "movie";
}

export function getPosterUrl(path: string | null, size: string = "w342"): string | null {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function getBackdropUrl(path: string | null, size: string = "w780"): string | null {
  if (!path) return null;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

export function getRatingColor(rating: number): string {
  if (rating >= 7) return "#10B981";
  if (rating >= 5) return "#F59E0B";
  return "#EF4444";
}
