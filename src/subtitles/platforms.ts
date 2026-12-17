import type { SubtitleFile } from '../../shared/opensubtitles';
import { releaseTokens } from './pickFile';

export interface StreamingPlatform {
  id: string;
  name: string;
  /** Lower-case release-name tags that mark a rip from this service ("NF" in "Show.S01E01.1080p.NF.WEB-DL"). */
  tags: string[];
}

/** Services whose web rips carry a recognisable tag. Their subtitles match that service's timing best. */
export const STREAMING_PLATFORMS: StreamingPlatform[] = [
  { id: 'netflix', name: 'Netflix', tags: ['nf', 'netflix'] },
  { id: 'prime', name: 'Prime Video', tags: ['amzn', 'amazon'] },
  { id: 'disney', name: 'Disney+', tags: ['dsnp', 'dsny', 'disney'] },
  { id: 'apple', name: 'Apple TV+', tags: ['atvp', 'aptv', 'itunes', 'it'] },
  { id: 'max', name: 'Max', tags: ['hmax', 'max'] },
  { id: 'hulu', name: 'Hulu', tags: ['hulu'] },
  { id: 'paramount', name: 'Paramount+', tags: ['pmtp', 'pmnt'] },
  { id: 'peacock', name: 'Peacock', tags: ['pcok'] },
  // Cinema showings are closest to the disc release (no streaming-service intro).
  { id: 'cinema', name: 'Cinema / Blu-ray', tags: ['bluray', 'bdrip', 'brrip', 'bdremux', 'remux'] },
];

export function platformName(id: string): string {
  return STREAMING_PLATFORMS.find((p) => p.id === id)?.name ?? 'Anywhere';
}

/** Whether a file's release name says it came from `platformId`. */
export function matchesPlatform(file: Pick<SubtitleFile, 'release' | 'fileName'>, platformId: string): boolean {
  const platform = STREAMING_PLATFORMS.find((p) => p.id === platformId);
  if (!platform) return false;
  const tokens = releaseTokens(`${file.release} ${file.fileName ?? ''}`);
  return platform.tags.some((t) => tokens.has(t));
}

export interface Recommendation {
  file: SubtitleFile;
  /** True when the pick came from the user's platform (not just popularity). */
  platformMatch: boolean;
}

/**
 * The file to pre-select: one ripped from the user's platform if any (its timing matches what they
 * watch), else the most trusted, most downloaded one. Hearing-impaired files are a last resort.
 */
export function recommendFile(files: SubtitleFile[], platformId: string): Recommendation | undefined {
  if (!files.length) return undefined;
  const maxDownloads = Math.max(1, ...files.map((f) => f.downloads));
  const popularity = (f: SubtitleFile) => Math.log10(1 + f.downloads) / Math.log10(1 + maxDownloads);
  const score = (f: SubtitleFile) =>
    (matchesPlatform(f, platformId) ? 3 : 0) + popularity(f) + (f.trusted ? 0.15 : 0) - (f.hearingImpaired ? 0.6 : 0);
  const file = files.reduce((best, f) => (score(f) > score(best) ? f : best));
  return { file, platformMatch: matchesPlatform(file, platformId) };
}
