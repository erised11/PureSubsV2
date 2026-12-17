import { DEFAULT_STYLE } from '../../store/styleStore';
import { displayAt, fitLines, translationDisplay, translationSlice } from '../display';
import { IDENTITY_MAPPING } from '../trackAlign';
import type { Cue } from '../types';

const cue = (index: number, start: number, end: number, text: string): Cue => ({
  index,
  start,
  end,
  text,
  italic: false,
});

describe('translationSlice', () => {
  it('returns the whole text when the main line is not split', () => {
    expect(translationSlice('I will see you tomorrow', [5], 0)).toBe('I will see you tomorrow');
  });

  it('shows the share of the translation that matches the visible piece of the main line', () => {
    // Main line split 4 + 2 words; the translation has 6 words.
    expect(translationSlice('one two three four five six', [4, 2], 0)).toBe('one two three four');
    expect(translationSlice('one two three four five six', [4, 2], 1)).toBe('five six');
  });

  it('never shows an empty slice', () => {
    expect(translationSlice('hello', [4, 1], 1)).toBe('hello');
  });

  it('splits scripts without spaces by character', () => {
    expect(translationSlice('明日また会いましょうね', [2, 2], 1)).toBe('ましょうね');
  });
});

describe('fitLines', () => {
  it('keeps short authored lines', () => {
    expect(fitLines('Hello\nthere', 2, 30)).toEqual(['Hello', 'there']);
  });

  it('widens lines instead of going over the line limit', () => {
    const lines = fitLines('one two three four five six seven eight', 2, 10);
    expect(lines.length).toBeLessThanOrEqual(2);
    expect(lines.join(' ')).toBe('one two three four five six seven eight');
  });
});

describe('translationDisplay', () => {
  const main = [cue(1, 0, 4000, 'uno dos tres cuatro cinco seis siete ocho')];
  const tr = [cue(1, 0, 4000, 'one two three four five six seven eight')];
  const style = { ...DEFAULT_STYLE, maxWords: 4 };

  it('follows the piece of the main line on screen', () => {
    const first = displayAt(main, 500, style, 360);
    const second = displayAt(main, 3500, style, 360);
    expect(first.lines.join(' ')).toBe('uno dos tres cuatro');
    expect(second.lines.join(' ')).toBe('cinco seis siete ocho');
    expect(translationDisplay(first, tr, 500, IDENTITY_MAPPING, DEFAULT_STYLE, 360).lines.join(' ')).toBe(
      'one two three four',
    );
    expect(translationDisplay(second, tr, 3500, IDENTITY_MAPPING, DEFAULT_STYLE, 360).lines.join(' ')).toBe(
      'five six seven eight',
    );
  });

  it('shows nothing while the main line is in a gap', () => {
    const gap = displayAt(main, 5000, style, 360);
    expect(
      translationDisplay(gap, [cue(1, 4500, 6000, 'stray')], 5000, IDENTITY_MAPPING, DEFAULT_STYLE, 360).lines,
    ).toEqual([]);
  });
});
