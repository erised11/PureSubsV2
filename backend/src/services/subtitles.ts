import {
  downloadSubtitle,
  login,
  searchSubtitles,
  type SubtitleFile,
  type SubtitleQuery,
} from '../../../shared/opensubtitles';
import { requireEnv, env } from '../lib/env';

// Login token for the app's own OpenSubtitles account, cached per server instance.
let osToken: string | null = null;

async function accountToken(apiKey: string): Promise<string | null> {
  const user = env('OPENSUBTITLES_USERNAME');
  const pass = env('OPENSUBTITLES_PASSWORD');
  if (!user || !pass) return null;
  osToken ??= await login(user, pass, apiKey);
  return osToken;
}

export function resetOpenSubtitlesToken(): void {
  osToken = null;
}

export function search(q: SubtitleQuery): Promise<SubtitleFile[]> {
  return searchSubtitles(q, { apiKey: requireEnv('OPENSUBTITLES_API_KEY') });
}

export async function download(fileId: number): Promise<{ content: string; fileName: string }> {
  const apiKey = requireEnv('OPENSUBTITLES_API_KEY');
  try {
    return await downloadSubtitle(fileId, { apiKey, userToken: await accountToken(apiKey) });
  } catch (e) {
    // The cached token may have expired: log in again once.
    if ((e as { status?: number }).status !== 401 || !osToken) throw e;
    osToken = null;
    return downloadSubtitle(fileId, { apiKey, userToken: await accountToken(apiKey) });
  }
}
