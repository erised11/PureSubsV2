// Client for the PureSubs API (backend/). Subtitle search is public; downloads need an account.
import type { SubtitleFile, SubtitleQuery } from '../../shared/opensubtitles';
import { useAuthStore } from '../store/authStore';

export type { SubtitleFile };

export function apiUrl(): string | null {
  return process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '') || null;
}

export function hasBackend(): boolean {
  return !!apiUrl();
}

export type ApiErrorCode =
  | 'sign_in_required'
  | 'quota_exceeded'
  | 'rate_limited'
  | 'busy'
  | 'download_failed'
  | 'bad_request'
  | 'network'
  | 'not_configured'
  | 'server_error';

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    public status: number,
    public details: Record<string, unknown> = {},
  ) {
    super(messageFor(code));
  }
}

function messageFor(code: ApiErrorCode): string {
  switch (code) {
    case 'sign_in_required':
      return 'Please sign in to download subtitles.';
    case 'quota_exceeded':
      return 'You’ve used this month’s free titles.';
    case 'rate_limited':
      return 'Too many requests. Wait a moment and try again.';
    case 'busy':
      return 'Subtitle downloads are busy right now. Please try again later.';
    case 'download_failed':
      return 'That subtitle couldn’t be downloaded. Try another file.';
    case 'not_configured':
      return 'Subtitle downloads aren’t switched on yet. You can import your own .srt file meanwhile.';
    case 'network':
      return 'Can’t reach PureSubs. Check your connection.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

async function request<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const base = apiUrl();
  if (!base) throw new ApiError('network', 0);
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body) headers['Content-Type'] = 'application/json';
  if (init.auth) {
    const token = await useAuthStore.getState().getAccessToken();
    if (!token) throw new ApiError('sign_in_required', 401);
    headers.Authorization = `Bearer ${token}`;
  }
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('network', 0);
  }
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = (typeof json.error === 'string' ? json.error : 'server_error') as ApiErrorCode;
    throw new ApiError(code, res.status, json);
  }
  return json as T;
}

export async function searchSubtitles(q: SubtitleQuery): Promise<SubtitleFile[]> {
  const params = new URLSearchParams({ type: q.type, tmdbId: String(q.tmdbId), languages: q.languages.join(',') });
  if (q.season !== undefined && q.season !== null) params.set('season', String(q.season));
  if (q.episode !== undefined && q.episode !== null) params.set('episode', String(q.episode));
  const res = await request<{ data: SubtitleFile[] }>(`/subtitles?${params.toString()}`);
  return res.data;
}

export interface DownloadRequest {
  fileId: number;
  type: 'movie' | 'tv';
  tmdbId: number;
  season?: number | null;
  episode?: number | null;
  language: string;
}

export interface DownloadResult {
  content: string;
  fileName: string;
  plus: boolean;
  /** Free titles left this month; null for Plus. */
  remaining: number | null;
}

export function downloadSubtitle(body: DownloadRequest): Promise<DownloadResult> {
  return request('/subtitles/download', { method: 'POST', body: JSON.stringify(body), auth: true });
}

export interface Me {
  userId: string;
  plus: boolean;
  plusExpiresAt: string | null;
  freeTitlesLimit: number;
  freeTitlesUsed: number;
  resetsAt: string;
}

export function getMe(): Promise<Me> {
  return request('/me', { auth: true });
}

export function deleteAccount(): Promise<void> {
  return request('/me', { method: 'DELETE', auth: true });
}
