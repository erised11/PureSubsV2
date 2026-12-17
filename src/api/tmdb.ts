/** Minimal TMDB v3 client. Docs: https://developer.themoviedb.org/reference */

const BASE = 'https://api.themoviedb.org/3';
const IMG = 'https://image.tmdb.org/t/p';

export type MediaType = 'movie' | 'tv';

export interface TitleSummary {
  id: number;
  type: MediaType;
  title: string;
  year: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  rating: number;
}

export interface TitleDetails extends TitleSummary {
  runtimeMin: number | null;
  genres: string[];
  imdbId: string | null;
  seasons: { number: number; name: string; episodeCount: number }[];
}

export interface Episode {
  number: number;
  name: string;
  runtimeMin: number | null;
}

export class TmdbError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

function token(): string {
  const t = process.env.EXPO_PUBLIC_TMDB_TOKEN;
  if (!t) throw new TmdbError('Missing EXPO_PUBLIC_TMDB_TOKEN. Add it to your .env file.');
  return t;
}

async function get<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ''}`, {
    headers: { Authorization: `Bearer ${token()}`, Accept: 'application/json' },
  });
  if (!res.ok) throw new TmdbError(`TMDB request failed (${res.status})`, res.status);
  return (await res.json()) as T;
}

export function mapSummary(r: any, fallbackType?: MediaType): TitleSummary | null {
  const type: MediaType | undefined = r.media_type ?? fallbackType;
  if (type !== 'movie' && type !== 'tv') return null; // skip people
  const date: string = (type === 'movie' ? r.release_date : r.first_air_date) ?? '';
  return {
    id: r.id,
    type,
    title: (type === 'movie' ? r.title : r.name) ?? 'Untitled',
    year: date.slice(0, 4),
    overview: r.overview ?? '',
    posterPath: r.poster_path ?? null,
    backdropPath: r.backdrop_path ?? null,
    rating: Math.round((r.vote_average ?? 0) * 10) / 10,
  };
}

const compact = <T>(xs: (T | null)[]) => xs.filter((x): x is T => x !== null);

export async function trending(type: MediaType): Promise<TitleSummary[]> {
  const d = await get<{ results: any[] }>(`/trending/${type}/week`);
  return compact(d.results.map((r) => mapSummary(r, type)));
}

export async function searchTitles(query: string): Promise<TitleSummary[]> {
  if (!query.trim()) return [];
  const d = await get<{ results: any[] }>('/search/multi', { query, include_adult: false });
  return compact(d.results.map((r) => mapSummary(r)));
}

export async function titleDetails(type: MediaType, id: number): Promise<TitleDetails> {
  const r = await get<any>(`/${type}/${id}`, { append_to_response: 'external_ids' });
  const base = mapSummary({ ...r, media_type: type })!;
  return {
    ...base,
    runtimeMin: type === 'movie' ? (r.runtime ?? null) : (r.episode_run_time?.[0] ?? null),
    genres: (r.genres ?? []).map((g: any) => g.name),
    imdbId: r.imdb_id ?? r.external_ids?.imdb_id ?? null,
    seasons: (r.seasons ?? [])
      .filter((s: any) => s.season_number > 0)
      .map((s: any) => ({ number: s.season_number, name: s.name, episodeCount: s.episode_count })),
  };
}

export async function seasonEpisodes(tvId: number, season: number): Promise<Episode[]> {
  const d = await get<{ episodes: any[] }>(`/tv/${tvId}/season/${season}`);
  return d.episodes.map((e) => ({ number: e.episode_number, name: e.name, runtimeMin: e.runtime ?? null }));
}

export function imageUrl(path: string | null, size: 'w185' | 'w342' | 'w780' | 'w1280' = 'w342'): string | null {
  return path ? `${IMG}/${size}${path}` : null;
}
