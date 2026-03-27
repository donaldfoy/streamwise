export interface Podcast {
  id: number;
  name: string;
  artist: string;
  artwork: string;
  episodeCount: number;
  genre: string;
  feedUrl?: string;
}

export interface PodcastEpisode {
  id: number;
  title: string;
  date: string;
  durationMs: number;
  audioUrl: string;
  description: string;
  artwork: string;
}

const BASE = "https://itunes.apple.com";

export interface PodcastInfo {
  description: string;
  feedUrl: string;
  website: string;
}

export async function getPodcastInfo(podcastId: number): Promise<PodcastInfo> {
  const domain = process.env.EXPO_PUBLIC_DOMAIN || "localhost:5000";
  const protocol = domain.startsWith("localhost") ? "http" : "https";
  const res = await fetch(`${protocol}://${domain}/api/podcast-info?id=${podcastId}`);
  if (!res.ok) return { description: "", feedUrl: "", website: "" };
  return res.json();
}

export async function searchPodcasts(query: string): Promise<Podcast[]> {
  const url = `${BASE}/search?term=${encodeURIComponent(query)}&media=podcast&entity=podcast&limit=20`;
  const res = await fetch(url);
  const data = await res.json();
  return (data.results || []).map(mapPodcast);
}

export async function getPodcastEpisodes(podcastId: number): Promise<PodcastEpisode[]> {
  const url = `${BASE}/lookup?id=${podcastId}&media=podcast&entity=podcastEpisode&limit=30`;
  const res = await fetch(url);
  const data = await res.json();
  return (data.results || [])
    .filter((r: any) => r.kind === "podcast-episode" && r.episodeUrl)
    .map((r: any) => ({
      id: r.trackId,
      title: r.trackName || "Untitled Episode",
      date: r.releaseDate || "",
      durationMs: r.trackTimeMillis || 0,
      audioUrl: r.episodeUrl,
      description: r.description || r.shortDescription || "",
      artwork: r.artworkUrl160 || r.artworkUrl100 || "",
    }));
}

export async function getFeaturedPodcasts(term: string): Promise<Podcast[]> {
  const url = `${BASE}/search?term=${encodeURIComponent(term)}&media=podcast&entity=podcast&limit=10`;
  const res = await fetch(url);
  const data = await res.json();
  return (data.results || []).map(mapPodcast);
}

function mapPodcast(r: any): Podcast {
  return {
    id: r.collectionId,
    name: r.collectionName,
    artist: r.artistName,
    artwork: (r.artworkUrl600 || r.artworkUrl100 || "").replace("100x100bb", "300x300bb"),
    episodeCount: r.trackCount || 0,
    genre: r.primaryGenreName || "Podcasts",
  };
}

export function formatDuration(ms: number): string {
  if (!ms) return "";
  const totalSecs = Math.floor(ms / 1000);
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export const PODCAST_CATEGORIES = [
  { label: "Film Reviews", query: "film review cinema movies" },
  { label: "TV Shows", query: "television TV show recap podcast" },
  { label: "Horror", query: "horror movie podcast" },
  { label: "Sci-Fi", query: "science fiction sci-fi movie podcast" },
  { label: "True Crime", query: "true crime documentary podcast" },
  { label: "Comedy", query: "comedy movie podcast" },
  { label: "Interviews", query: "filmmaker director interview podcast" },
  { label: "Animation", query: "animation anime cartoon podcast" },
];
