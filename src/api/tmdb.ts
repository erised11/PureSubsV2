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
  /** ISO 639-1 code of the original audio, e.g. "es". */
  originalLanguage: string | null;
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

/** TMDB uses plain ISO 639-1 codes; subtitle codes can carry a region ("pt-br", "zh-cn"). */
export function tmdbLanguage(subtitleCode: string): string {
  return subtitleCode.split('-')[0].toLowerCase();
}

/** Popular, well-rated titles originally made in `subtitleCode`'s language: good material for learners. */
export async function popularInLanguage(type: MediaType, subtitleCode: string): Promise<TitleSummary[]> {
  const d = await get<{ results: any[] }>(`/discover/${type}`, {
    with_original_language: tmdbLanguage(subtitleCode),
    sort_by: 'popularity.desc',
    'vote_count.gte': 150,
    include_adult: false,
  });
  return compact(d.results.map((r) => mapSummary(r, type)));
}

export type DiscoverSort = 'popular' | 'top' | 'new';

export interface Page<T> {
  results: T[];
  page: number;
  totalPages: number;
}

const SORT_PARAMS: Record<DiscoverSort, Record<string, string | number>> = {
  popular: { sort_by: 'popularity.desc', 'vote_count.gte': 50 },
  top: { sort_by: 'vote_average.desc', 'vote_count.gte': 300 },
  // Newest with enough votes to be worth watching (and to have subtitles yet).
  new: { sort_by: 'primary_release_date.desc', 'vote_count.gte': 40 },
};

/**
 * One page of titles originally made in `subtitleCode`'s language, for the "See all" screen.
 * TV sorts by first air date instead of release date.
 */
export async function discoverInLanguage(
  type: MediaType,
  subtitleCode: string,
  opts: { sort?: DiscoverSort; genreId?: number | null; page?: number } = {},
): Promise<Page<TitleSummary>> {
  const sort = { ...SORT_PARAMS[opts.sort ?? 'popular'] };
  if (type === 'tv' && sort.sort_by === 'primary_release_date.desc') sort.sort_by = 'first_air_date.desc';
  const today = new Date().toISOString().slice(0, 10);
  const d = await get<{ results: any[]; page: number; total_pages: number }>(`/discover/${type}`, {
    with_original_language: tmdbLanguage(subtitleCode),
    include_adult: false,
    page: opts.page ?? 1,
    ...sort,
    ...(opts.genreId ? { with_genres: opts.genreId } : {}),
    // Skip announced titles that aren't out yet.
    ...(type === 'movie' ? { 'primary_release_date.lte': today } : { 'first_air_date.lte': today }),
  });
  return { results: compact(d.results.map((r) => mapSummary(r, type))), page: d.page, totalPages: d.total_pages };
}

/** One page of this week's trending titles. */
export async function trendingPage(type: MediaType, page = 1): Promise<Page<TitleSummary>> {
  const d = await get<{ results: any[]; page: number; total_pages: number }>(`/trending/${type}/week`, { page });
  return { results: compact(d.results.map((r) => mapSummary(r, type))), page: d.page, totalPages: d.total_pages };
}

export interface Genre {
  id: number;
  name: string;
}

export async function genres(type: MediaType): Promise<Genre[]> {
  const d = await get<{ genres: Genre[] }>(`/genre/${type}/list`);
  return d.genres;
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
    originalLanguage: r.original_language ?? null,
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
