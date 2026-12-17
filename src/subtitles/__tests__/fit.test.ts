import { BUILTIN_PRESETS, DEFAULT_STYLE } from '../../store/styleStore';
import { BOX_PADDING_X, charsPerLineFor } from '../fit';
import { getFont } from '../fonts';
import { chunkCue } from '../layout';

const PREVIEW = 'The quick brown fox jumps over the lazy dog as the night train rolls past the station.';

describe('charsPerLineFor', () => {
  it('fits fewer characters for bold, bigger text and the background box', () => {
    const base = { ...DEFAULT_STYLE, bold: false, background: false };
    const regular = charsPerLineFor(350, base);
    expect(charsPerLineFor(350, { ...base, bold: true })).toBeLessThan(regular);
    expect(charsPerLineFor(350, { ...base, background: true })).toBeLessThan(regular);
    expect(charsPerLineFor(350, { ...base, size: 40 })).toBeLessThan(regular);
  });

  it.each(BUILTIN_PRESETS.map((p) => [p.name, p.style] as const))(
    '%s: every line fits the width and the line limit holds',
    (_name, style) => {
      const width = 350; // iPhone stage width after padding
      const chunks = chunkCue(PREVIEW, {
        maxWords: style.maxWords,
        maxLines: style.maxLines,
        charsPerLine: charsPerLineFor(width, style),
      });
      // Estimated rendered width of the longest line, using the font's average glyph width.
      const font = getFont(style.font);
      const available = width - (style.background ? BOX_PADDING_X * 2 : 0);
      for (const lines of chunks) {
        expect(lines.length).toBeLessThanOrEqual(style.maxLines);
        for (const line of lines) {
          const estimate = line.length * style.size * font.widthFactor * (style.bold ? 1.08 : 1);
          expect(estimate).toBeLessThanOrEqual(available);
        }
      }
    },
  );
});
