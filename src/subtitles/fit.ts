import type { SubtitleStyle } from '../store/styleStore';
import { getFont } from './fonts';
import { estimateCharsPerLine } from './layout';

/** Horizontal padding inside the optional background box (each side). */
export const BOX_PADDING_X = 14;
export const BOX_PADDING_Y = 6;
/** Bold faces run roughly this much wider than regular. */
const BOLD_WIDTH = 1.08;
/** Leave headroom: the estimate is an average and real lines contain wide letters. */
const SAFETY = 0.92;

export const lineHeightFor = (size: number) => Math.round(size * 1.3);

/**
 * How many characters fit on one subtitle line for this style in a container `widthPx` wide.
 * Accounts for the font's average glyph width, bold, and the background box padding.
 */
export function charsPerLineFor(widthPx: number, style: SubtitleStyle): number {
  const available = (widthPx - (style.background ? BOX_PADDING_X * 2 : 0)) * SAFETY;
  const factor = getFont(style.font).widthFactor * (style.bold ? BOLD_WIDTH : 1);
  return estimateCharsPerLine(available, style.size, factor);
}
