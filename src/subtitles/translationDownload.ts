import { downloadSubtitle, searchSubtitles } from '../api/backend';
import type { LibraryItem, SecondaryTrack } from '../store/libraryStore';
import { setTranslation } from './library';
import { pickMatchingFile } from './pickFile';

export interface TitleRef {
  type: 'movie' | 'tv';
  tmdbId: number;
  season: number | null;
  episode: number | null;
}

/** The title a library item belongs to, or null for imported files and the demo. */
export function titleRefOf(item: LibraryItem): TitleRef | null {
  if (!item.tmdbId || !item.type) return null;
  if (item.type === 'movie') return { type: 'movie', tmdbId: item.tmdbId, season: null, episode: null };
  // Items saved before season/episode were stored have them in the id: "tv-1399-s1e3-en".
  const m = /-s(\d+)e(\d+)/.exec(item.id);
  const season = item.season ?? (m ? Number(m[1]) : null);
  const episode = item.episode ?? (m ? Number(m[2]) : null);
  if (season === null || episode === null) return null;
  return { type: 'tv', tmdbId: item.tmdbId, season, episode };
}

export class NoTranslationFound extends Error {}

/**
 * Find, download and attach a translation in `language` for a library item. Prefers a file from the
 * same release so the timing already matches. Downloading another language of the same title doesn't
 * use another free title.
 */
export async function downloadTranslation(item: LibraryItem, language: string): Promise<SecondaryTrack> {
  const ref = titleRefOf(item);
  if (!ref) throw new Error('Translations can only be downloaded for titles found in Search or Discover.');
  const files = await searchSubtitles({ ...ref, languages: [language] });
  const file = pickMatchingFile(files, { release: item.release, fps: item.fps });
  if (!file) throw new NoTranslationFound('No subtitles in that language for this title yet.');
  const res = await downloadSubtitle({ ...ref, fileId: file.fileId, language });
  return setTranslation(item.id, { content: res.content, language, release: file.release });
}
