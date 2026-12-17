import type { Cue } from './types';

export interface LayoutOptions {
  /** Max words on screen at once. Infinity/0 = no limit. */
  maxWords: number;
  /** Max visual lines on screen at once. */
  maxLines: number;
  /** Estimated characters that fit on one line at the current font size and width. */
  charsPerLine: number;
}

export interface VisibleText {
  lines: string[];
  chunkIndex: number;
  chunkCount: number;
}

/** Greedy word wrap. A single word longer than the line still gets its own line. */
export function wrapWords(words: string[], charsPerLine: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= charsPerLine) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Split a cue into on-screen chunks, each with at most maxWords words that wrap into at most
 * maxLines lines. Returns each chunk's lines.
 */
export function chunkCue(text: string, opts: LayoutOptions): string[][] {
  const maxWords = opts.maxWords > 0 ? opts.maxWords : Infinity;
  const maxLines = Math.max(1, opts.maxLines);
  const cpl = Math.max(4, opts.charsPerLine);

  // Fast path: keep the author's own line breaks when they already fit.
  const authored = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const words = authored.join(' ').split(/\s+/).filter(Boolean);
  if (words.length <= maxWords && authored.length <= maxLines && authored.every((l) => l.length <= cpl)) {
    return [authored];
  }

  const chunks: string[][] = [];
  let current: string[] = [];
  for (const w of words) {
    const candidate = [...current, w];
    const fits = candidate.length <= maxWords && wrapWords(candidate, cpl).length <= maxLines;
    if (fits || current.length === 0) current = candidate;
    else {
      chunks.push(wrapWords(current, cpl));
      current = [w];
    }
  }
  if (current.length) chunks.push(wrapWords(current, cpl));
  return chunks;
}

/**
 * Which part of `cue` to show at media time t. Each chunk gets a time slice proportional to
 * its word count, so reading pace stays even.
 */
export function visibleText(cue: Cue, t: number, opts: LayoutOptions): VisibleText {
  const chunks = chunkCue(cue.text, opts);
  if (chunks.length === 1) return { lines: chunks[0], chunkIndex: 0, chunkCount: 1 };

  const counts = chunks.map((c) => c.join(' ').split(' ').length);
  const total = counts.reduce((a, b) => a + b, 0);
  const progress = Math.min(Math.max((t - cue.start) / (cue.end - cue.start), 0), 0.999999);
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    acc += counts[i] / total;
    if (progress < acc) return { lines: chunks[i], chunkIndex: i, chunkCount: chunks.length };
  }
  const last = chunks.length - 1;
  return { lines: chunks[last], chunkIndex: last, chunkCount: chunks.length };
}

/** Rough characters-per-line estimate for a proportional font. */
export function estimateCharsPerLine(widthPx: number, fontSizePx: number, widthFactor = 0.52): number {
  return Math.max(8, Math.floor(widthPx / (fontSizePx * widthFactor)));
}
