import { chunkCue, estimateCharsPerLine, visibleText, wrapWords } from '../layout';
import type { Cue } from '../types';

const mk = (text: string, start = 0, end = 10_000): Cue => ({ index: 0, start, end, text, italic: false });

describe('wrapWords', () => {
  it('wraps greedily at the character budget', () => {
    expect(wrapWords('the quick brown fox jumps'.split(' '), 10)).toEqual(['the quick', 'brown fox', 'jumps']);
  });
  it('keeps an over-long word on its own line', () => {
    expect(wrapWords(['supercalifragilistic', 'ok'], 8)).toEqual(['supercalifragilistic', 'ok']);
  });
});

describe('chunkCue', () => {
  it('keeps authored line breaks when they fit', () => {
    expect(chunkCue('Hello there,\ngeneral.', { maxWords: 0, maxLines: 2, charsPerLine: 30 })).toEqual([
      ['Hello there,', 'general.'],
    ]);
  });

  it('respects maxWords', () => {
    const chunks = chunkCue('one two three four five six seven', { maxWords: 3, maxLines: 3, charsPerLine: 40 });
    expect(chunks).toEqual([['one two three'], ['four five six'], ['seven']]);
  });

  it('respects maxLines by re-wrapping into more chunks', () => {
    const chunks = chunkCue('aaaa bbbb cccc dddd eeee ffff', { maxWords: 0, maxLines: 1, charsPerLine: 9 });
    expect(chunks).toEqual([['aaaa bbbb'], ['cccc dddd'], ['eeee ffff']]);
    chunks.forEach((c) => expect(c.length).toBeLessThanOrEqual(1));
  });

  it('merges authored lines when maxLines is smaller', () => {
    expect(chunkCue('Hi.\nThere.', { maxWords: 0, maxLines: 1, charsPerLine: 30 })).toEqual([['Hi. There.']]);
  });
});

describe('visibleText', () => {
  const opts = { maxWords: 2, maxLines: 2, charsPerLine: 40 };

  it('returns the whole cue when it fits', () => {
    expect(visibleText(mk('Hi you'), 5000, opts)).toEqual({ lines: ['Hi you'], chunkIndex: 0, chunkCount: 1 });
  });

  it('advances chunks proportionally to word count over the cue duration', () => {
    const c = mk('a b c d', 0, 4000); // 2 chunks of 2 words -> 0-2000, 2000-4000
    expect(visibleText(c, 0, opts).lines).toEqual(['a b']);
    expect(visibleText(c, 1999, opts).lines).toEqual(['a b']);
    expect(visibleText(c, 2000, opts).lines).toEqual(['c d']);
    expect(visibleText(c, 3999, opts)).toMatchObject({ lines: ['c d'], chunkIndex: 1, chunkCount: 2 });
  });

  it('gives shorter final chunks a shorter slice', () => {
    const c = mk('a b c', 0, 3000); // [a b] gets 2/3, [c] gets 1/3
    expect(visibleText(c, 1900, opts).lines).toEqual(['a b']);
    expect(visibleText(c, 2100, opts).lines).toEqual(['c']);
  });
});

describe('estimateCharsPerLine', () => {
  it('scales inversely with font size, with a floor', () => {
    expect(estimateCharsPerLine(350, 28)).toBeGreaterThan(estimateCharsPerLine(350, 40));
    expect(estimateCharsPerLine(10, 100)).toBe(8);
  });
});
