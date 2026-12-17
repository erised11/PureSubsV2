import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { fontStyleFor, useSubtitleFont } from '../subtitles/fonts';
import { BOX_PADDING_X, BOX_PADDING_Y, charsPerLineFor, lineHeightFor } from '../subtitles/fit';
import { chunkCue } from '../subtitles/layout';
import { tokenizeLine } from '../subtitles/words';
import type { SubtitleStyle } from '../store/styleStore';
import { isLightColor, withAlpha } from '../utils/color';

/** Renders subtitle lines with the user's style. Pure presentational. */
export function SubtitleText({
  lines,
  style,
  forceItalic = false,
  language,
  onWordPress,
  testID = 'subtitle-text',
}: {
  lines: string[];
  style: SubtitleStyle;
  forceItalic?: boolean;
  /** Helps split languages written without spaces. */
  language?: string;
  /** Makes each word tappable. */
  onWordPress?: (word: string) => void;
  testID?: string;
}) {
  const fontReady = useSubtitleFont(style.font);
  if (lines.length === 0) return null;
  const italic = style.italic || forceItalic;
  const textStyle = {
    // Until a downloaded font is ready, fall back to the system font with the same weight/style.
    ...(fontReady ? fontStyleFor(style.font, style.bold, italic) : fontStyleFor('system', style.bold, italic)),
    fontSize: style.size,
    lineHeight: lineHeightFor(style.size),
    color: style.color,
  };
  return (
    <View
      testID={testID}
      accessibilityLiveRegion="polite"
      style={[styles.wrap, style.background && [styles.box, { backgroundColor: boxBackground(style.boxColor) }]]}
    >
      {lines.map((line, i) => (
        <Text
          key={i}
          // Each entry is exactly one visual line: if the width estimate was off, shrink slightly
          // instead of wrapping, so the "Lines" setting is always respected.
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={[styles.line, textStyle, style.shadow && styles.shadow]}
        >
          {onWordPress
            ? tokenizeLine(line, language).map((tok, j) =>
                tok.word ? (
                  <Text
                    key={j}
                    accessibilityRole="button"
                    accessibilityHint="Look up this word"
                    onPress={() => onWordPress(tok.text)}
                  >
                    {tok.text}
                  </Text>
                ) : (
                  tok.text
                ),
              )
            : line}
        </Text>
      ))}
    </View>
  );
}

/** Dark boxes are slightly see-through (classic subtitle look); coloured highlights are solid. */
export function boxBackground(hex: string): string {
  return isLightColor(hex) ? hex : withAlpha(hex, 0.85);
}

export const PREVIEW_TEXT = 'The quick brown fox jumps over the lazy dog as the night train rolls past the station.';

/** Fixed height of the settings preview, so the controls below never move. */
export const PREVIEW_HEIGHT = 200;
const PREVIEW_PAD_X = 14;
const PREVIEW_PAD_Y = 22;

/**
 * Live preview that applies the words-per-screen and lines limits exactly like the viewer,
 * cycling through the pieces a long line gets split into. The box never changes height:
 * if the text is taller than the box it is scaled down to fit.
 */
export function StylePreview({
  style,
  text = PREVIEW_TEXT,
  intervalMs = 1600,
}: {
  style: SubtitleStyle;
  text?: string;
  intervalMs?: number;
}) {
  const [width, setWidth] = useState(320);
  const [tick, setTick] = useState(0);
  const chunks = useMemo(
    () =>
      chunkCue(text, {
        maxWords: style.maxWords,
        maxLines: style.maxLines,
        charsPerLine: charsPerLineFor(width - PREVIEW_PAD_X * 2, style),
      }),
    [text, style, width],
  );
  useEffect(() => {
    if (chunks.length < 2) return;
    const id = setInterval(() => setTick((t) => t + 1), intervalMs);
    return () => clearInterval(id);
  }, [chunks.length, intervalMs]);
  const index = tick % chunks.length;

  // Size for the tallest piece so the scale doesn't change while cycling.
  const tallest = Math.max(...chunks.map((c) => c.length));
  const needed = tallest * lineHeightFor(style.size) + (style.background ? BOX_PADDING_Y * 2 : 0);
  const scale = Math.min(1, (PREVIEW_HEIGHT - PREVIEW_PAD_Y * 2) / needed);

  return (
    <View
      style={[styles.preview, { backgroundColor: style.screenColor }]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      testID="style-preview"
    >
      <View style={{ transform: [{ scale }] }} testID="style-preview-content">
        <SubtitleText lines={chunks[index]} style={style} />
      </View>
      {chunks.length > 1 && (
        <View style={styles.dots} accessibilityLabel={`Part ${index + 1} of ${chunks.length}`}>
          {chunks.map((_, i) => (
            <View key={i} style={[styles.dot, i === index && styles.dotOn]} />
          ))}
        </View>
      )}
      {scale < 1 && <Text style={styles.scaled}>Shown smaller to fit</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', alignSelf: 'center', maxWidth: '100%' },
  box: {
    borderRadius: 10,
    paddingHorizontal: BOX_PADDING_X,
    paddingVertical: BOX_PADDING_Y,
  },
  line: { textAlign: 'center' },
  shadow: { textShadowColor: 'rgba(0,0,0,0.95)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 6 },
  preview: {
    borderRadius: 18,
    height: PREVIEW_HEIGHT,
    paddingHorizontal: PREVIEW_PAD_X,
    paddingVertical: PREVIEW_PAD_Y,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scaled: { position: 'absolute', top: 8, right: 12, color: '#6E6A63', fontSize: 11 },
  dots: { position: 'absolute', bottom: 10, alignSelf: 'center', flexDirection: 'row', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#3A3A44' },
  dotOn: { backgroundColor: '#F5A524' },
});
