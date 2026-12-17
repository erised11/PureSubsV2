/** A piece of a subtitle line: either a word that can be tapped, or the spaces/punctuation between words. */
export interface Token {
  text: string;
  word: boolean;
}

/** Scripts written without spaces between words. */
const NO_SPACES =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
/**
 * Letters, combining marks and digits, joined by inner apostrophes or hyphens
 * ("l'homme", "don't", "bien-être"). Han characters are taken one at a time as a fallback.
 */
const WORD = /\p{Script=Han}|[\p{L}\p{M}\p{N}]+(?:['’-][\p{L}\p{M}\p{N}]+)*/gu;

type SegmenterLike = new (
  locale?: string,
  options?: { granularity: 'word' },
) => { segment(s: string): Iterable<{ segment: string; isWordLike?: boolean }> };

function segmenter(): SegmenterLike | undefined {
  return (Intl as unknown as { Segmenter?: SegmenterLike }).Segmenter;
}

function splitWithRegex(line: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of line.matchAll(WORD)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ text: line.slice(last, i), word: false });
    out.push({ text: m[0], word: true });
    last = i + m[0].length;
  }
  if (last < line.length) out.push({ text: line.slice(last), word: false });
  return out;
}

/**
 * Split one line into tokens; joining every token's text gives the line back unchanged.
 * Languages without spaces (Japanese, Chinese, Thai…) use the platform's word segmenter when it has one.
 */
export function tokenizeLine(line: string, language?: string): Token[] {
  const Seg = NO_SPACES.test(line) ? segmenter() : undefined;
  if (Seg) {
    const out: Token[] = [];
    for (const s of new Seg(language || undefined, { granularity: 'word' }).segment(line)) {
      out.push({ text: s.segment, word: !!s.isWordLike });
    }
    return out;
  }
  return splitWithRegex(line);
}
