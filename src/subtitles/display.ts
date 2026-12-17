import type { SubtitleStyle } from '../store/styleStore';
import { activeCues } from './cueIndex';
import { charsPerLineFor } from './fit';
import { chunkCue, visibleText, wrapWords } from './layout';
import { mapTime, pairedCue, type TrackMapping } from './trackAlign';
import type { Cue } from './types';

export interface TrackDisplay {
  /** Visual lines to draw right now (empty in a gap). */
  lines: string[];
  italic: boolean;
  /** The cue being shown (overlapping cues are merged into one), or null in a gap. */
  cue: Cue | null;
  /** Which on-screen piece of the cue is showing, when a long cue is split by the words/lines limits. */
  chunkIndex?: number;
  chunkCount?: number;
  /** Word count of each piece (sums to the cue's word count). */
  chunkWords?: number[];
}

export const EMPTY_DISPLAY: TrackDisplay = {
  lines: [],
  italic: false,
  cue: null,
  chunkIndex: 0,
  chunkCount: 1,
  chunkWords: [],
};

/** The cue showing at `t`; overlapping cues are merged into one. */
function cueAt(cues: Cue[], t: number): Cue | null {
  const active = activeCues(cues, t);
  if (active.length === 0) return null;
  if (active.length === 1) return active[0];
  return {
    ...active[active.length - 1],
    start: Math.max(...active.map((c) => c.start)),
    end: Math.min(...active.map((c) => c.end)),
    text: active.map((c) => c.text).join('\n'),
  };
}

/** What one track shows at media time `t` in a stage `widthPx` wide, using `style`'s line and word limits. */
export function displayAt(cues: Cue[], t: number, style: SubtitleStyle, widthPx: number): TrackDisplay {
  const cue = cueAt(cues, t);
  if (!cue) return EMPTY_DISPLAY;
  const opts = { maxWords: style.maxWords, maxLines: style.maxLines, charsPerLine: charsPerLineFor(widthPx, style) };
  const v = visibleText(cue, t, opts);
  const chunkWords =
    v.chunkCount === 1 ? [wordCount(cue.text)] : chunkCue(cue.text, opts).map((c) => wordCount(c.join(' ')));
  return { lines: v.lines, italic: cue.italic, cue, chunkIndex: v.chunkIndex, chunkCount: v.chunkCount, chunkWords };
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Words of `text`, or characters for scripts written without spaces (Chinese, Japanese, Thai),
 * with the string that joins them back.
 */
function units(text: string): { parts: string[]; joiner: string } {
  const words = text.split(/\s+/).filter(Boolean);
  // Chinese, Japanese and Thai: split by character (Korean uses spaces).
  if (words.length < 3 && /[\u3040-\u30ff\u3400-\u9fff\u0e00-\u0e7f]/.test(text)) {
    return { parts: [...text.replace(/\s+/g, '')], joiner: '' };
  }
  return { parts: words, joiner: ' ' };
}

/**
 * The share of `text` that goes with piece `index` of the main line, which was split into pieces of
 * `chunkWords` words. Translations follow roughly the same order, so the same share of the
 * translation's words is shown.
 */
export function translationSlice(text: string, chunkWords: number[], index: number): string {
  if (chunkWords.length <= 1) return text;
  const total = chunkWords.reduce((a, b) => a + b, 0);
  if (total === 0) return text;
  const { parts, joiner } = units(text.replace(/\n/g, ' '));
  const before = chunkWords.slice(0, index).reduce((a, b) => a + b, 0);
  // Never start past the end: a short translation still shows its last word with the last piece.
  const from = Math.min(Math.round((before / total) * parts.length), Math.max(0, parts.length - 1));
  const to =
    index >= chunkWords.length - 1 ? parts.length : Math.round(((before + chunkWords[index]) / total) * parts.length);
  // Never show nothing while the main line shows something.
  const slice = parts.slice(from, Math.max(to, Math.min(from + 1, parts.length)));
  return slice.join(joiner);
}

/** Wrap `text` into at most `maxLines` lines, widening lines (the text shrinks to fit) rather than dropping words. */
export function fitLines(text: string, maxLines: number, charsPerLine: number): string[] {
  const authored = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (authored.length <= maxLines && authored.every((l) => l.length <= charsPerLine)) return authored;
  const { parts, joiner } = units(authored.join(' '));
  if (!joiner) {
    const per = Math.max(charsPerLine, Math.ceil(parts.length / maxLines));
    const lines: string[] = [];
    for (let i = 0; i < parts.length; i += per) lines.push(parts.slice(i, i + per).join(''));
    return lines;
  }
  let cpl = charsPerLine;
  let lines = wrapWords(parts, cpl);
  while (lines.length > maxLines) {
    cpl += 2;
    lines = wrapWords(parts, cpl);
  }
  return lines;
}

/**
 * The translation line to show with `main`. It follows the main line's cue (not its own clock), so
 * the two always belong together, and when the main cue is split into pieces, only the matching
 * share of the translation is shown. Falls back to the translation's own timing when no cue pairs up.
 */
export function translationDisplay(
  main: TrackDisplay,
  translationCues: Cue[],
  t: number,
  mapping: TrackMapping,
  style: SubtitleStyle,
  widthPx: number,
): TrackDisplay {
  const cpl = charsPerLineFor(widthPx, style);
  const paired = main.cue ? pairedCue(main.cue, translationCues, mapping) : undefined;
  if (!paired) {
    const own = cueAt(translationCues, mapTime(t, mapping));
    // In a main-line gap, don't show a stray translation either: the two lines appear together.
    if (!own || !main.cue) return EMPTY_DISPLAY;
    return { ...EMPTY_DISPLAY, lines: fitLines(own.text, style.maxLines, cpl), italic: own.italic, cue: own };
  }
  const text = translationSlice(paired.text, main.chunkWords ?? [], main.chunkIndex ?? 0);
  return {
    lines: fitLines(text, style.maxLines, cpl),
    italic: paired.italic,
    cue: paired,
    chunkIndex: main.chunkIndex,
    chunkCount: main.chunkCount,
    chunkWords: [],
  };
}
