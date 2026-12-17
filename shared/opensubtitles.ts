// OpenSubtitles.com REST client used by the backend. Credentials are passed in (from server
// secrets), never bundled into the app. Pure apart from the global fetch.
// Docs: https://opensubtitles.stoplight.io/docs/opensubtitles-api

const BASE = 'https://api.opensubtitles.com/api/v1';
const USER_AGENT = 'PureSubs v1.0';

export interface SubtitleFile {
  fileId: number;
  fileName: string;
  release: string;
  language: string;
  downloads: number;
  hearingImpaired: boolean;
  trusted: boolean;
  fps: number | null;
}

export interface SubtitleQuery {
  type: 'movie' | 'tv';
  tmdbId: number;
  languages: string[];
  season?: number | null;
  episode?: number | null;
}

export interface OsCredentials {
  apiKey: string;
  /** Bearer token for the app's OpenSubtitles (VIP/API plan) account; raises download limits. */
  userToken?: string | null;
}

export class OpenSubtitlesError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

function headers(c: OsCredentials): Record<string, string> {
  const h: Record<string, string> = {
    'Api-Key': c.apiKey,
    'User-Agent': USER_AGENT,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
  if (c.userToken) h.Authorization = `Bearer ${c.userToken}`;
  return h;
}

/** The API wants params sorted and lowercase, or it redirects. */
export function buildSearchParams(q: SubtitleQuery): string {
  const p: Record<string, string> = {
    languages: q.languages
      .map((l) => l.toLowerCase())
      .sort()
      .join(','),
    order_by: 'download_count',
  };
  if (q.type === 'movie') p.tmdb_id = String(q.tmdbId);
  else {
    p.parent_tmdb_id = String(q.tmdbId);
    if (q.season !== undefined && q.season !== null) p.season_number = String(q.season);
    if (q.episode !== undefined && q.episode !== null) p.episode_number = String(q.episode);
  }
  return Object.keys(p)
    .sort()
    .map((k) => `${k}=${encodeURIComponent(p[k])}`)
    .join('&');
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapSearchResults(json: any): SubtitleFile[] {
  const out: SubtitleFile[] = [];
  for (const item of json?.data ?? []) {
    const a = item.attributes ?? {};
    const file = a.files?.[0];
    if (!file) continue;
    out.push({
      fileId: file.file_id,
      fileName: file.file_name ?? a.release ?? 'subtitle',
      release: a.release ?? file.file_name ?? 'Unknown release',
      language: a.language ?? '',
      downloads: a.download_count ?? 0,
      hearingImpaired: !!a.hearing_impaired,
      trusted: !!a.from_trusted,
      fps: a.fps || null,
    });
  }
  return out.sort((x, y) => y.downloads - x.downloads);
}

export async function searchSubtitles(q: SubtitleQuery, c: OsCredentials): Promise<SubtitleFile[]> {
  const res = await fetch(`${BASE}/subtitles?${buildSearchParams(q)}`, { headers: headers({ apiKey: c.apiKey }) });
  if (!res.ok) throw new OpenSubtitlesError(`Subtitle search failed (${res.status})`, res.status);
  return mapSearchResults(await res.json());
}

export async function login(username: string, password: string, apiKey: string): Promise<string> {
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: headers({ apiKey }),
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw new OpenSubtitlesError(`OpenSubtitles login failed (${res.status})`, res.status);
  return ((await res.json()) as { token: string }).token;
}

/** Request a download link for a file and fetch its text. */
export async function downloadSubtitle(
  fileId: number,
  c: OsCredentials,
): Promise<{ content: string; fileName: string }> {
  const res = await fetch(`${BASE}/download`, {
    method: 'POST',
    headers: headers(c),
    body: JSON.stringify({ file_id: fileId, sub_format: 'srt' }),
  });
  if (!res.ok) throw new OpenSubtitlesError(`OpenSubtitles download failed (${res.status})`, res.status);
  const meta = (await res.json()) as { link: string; file_name: string };
  const fileRes = await fetch(meta.link);
  if (!fileRes.ok) throw new OpenSubtitlesError(`Could not fetch subtitle file (${fileRes.status})`, fileRes.status);
  return { content: await fileRes.text(), fileName: meta.file_name };
}
