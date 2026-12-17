import type { SubtitleFile } from '../../shared/opensubtitles';

/** Release name → comparable tokens: "Dune.Part.Two.2024.1080p.WEB-DL.DDP5.1" → {dune, part, two, 2024, 1080p, web, dl, ddp5}. */
export function releaseTokens(release: string): Set<string> {
  return new Set(
    release
      .toLowerCase()
      .replace(/\.(srt|vtt|sub|txt)$/, '')
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 1),
  );
}

function similarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared++;
  return shared / (a.size + b.size - shared);
}

/**
 * The best translation file to pair with the main file: the same release (so the timing matches)
 * beats popularity. Hearing-impaired files are a last resort because their extra "[music]" lines
 * clutter the translation.
 */
export function pickMatchingFile(
  files: SubtitleFile[],
  main?: { release: string; fps?: number | null },
): SubtitleFile | undefined {
  if (!files.length) return undefined;
  const mainTokens = main ? releaseTokens(main.release) : new Set<string>();
  const maxDownloads = Math.max(1, ...files.map((f) => f.downloads));
  const score = (f: SubtitleFile) =>
    3 * similarity(mainTokens, releaseTokens(f.release || f.fileName)) +
    (main?.fps && f.fps && Math.abs(main.fps - f.fps) < 0.01 ? 0.5 : 0) +
    Math.log10(1 + f.downloads) / Math.log10(1 + maxDownloads) -
    (f.hearingImpaired ? 0.6 : 0) +
    (f.trusted ? 0.1 : 0);
  return files.reduce((best, f) => (score(f) > score(best) ? f : best));
}
