import { Pressable, Text, View } from 'react-native';
import { BOX_PADDING_Y, lineHeightFor } from '../subtitles/fit';
import type { TrackDisplay } from '../subtitles/display';
import { translationLineStyle, type SubtitleStyle, type TranslationStyle } from '../store/styleStore';
import { createStyles, fonts, radius } from '../theme';
import { SubtitleText } from './SubtitleText';

/** Height of `lines` lines in `style`, including the highlight box padding. */
export function slotHeight(style: SubtitleStyle, lines: number): number {
  return lines * lineHeightFor(style.size) + (style.background ? BOX_PADDING_Y * 2 : 0);
}

/**
 * The main subtitle line plus, optionally, the translation line. Each sits in a fixed-height slot,
 * with its text pinned to the edge where the two meet, so neither line moves when the other one
 * changes length, ends early, or disappears.
 */
export function DualSubtitle({
  main,
  translation,
  style,
  translationStyle,
  hidden,
  revealed,
  onReveal,
  language,
  onWordPress,
}: {
  main: TrackDisplay;
  /** Null when the title has no translation track. */
  translation: TrackDisplay | null;
  style: SubtitleStyle;
  translationStyle: TranslationStyle;
  /** The translation is switched off for this title. */
  hidden: boolean;
  /** The current line's translation was revealed with a tap while hidden. */
  revealed: boolean;
  onReveal: () => void;
  language?: string;
  onWordPress?: (word: string) => void;
}) {
  const s = useS();
  const above = translationStyle.position === 'above';
  const mainText = (
    <SubtitleText
      lines={main.lines}
      style={style}
      forceItalic={main.italic}
      language={language}
      onWordPress={onWordPress}
    />
  );
  if (!translation) {
    return (
      <View
        style={[
          s.slot,
          {
            minHeight: slotHeight(style, style.maxLines),
            justifyContent: style.position === 'top' ? 'flex-start' : 'flex-end',
          },
        ]}
      >
        {mainText}
      </View>
    );
  }

  const trStyle = translationLineStyle(style, translationStyle);
  const showText = !hidden || revealed;
  // While hidden, offer the reveal only when there is something to reveal and a main line to go with it.
  const offerReveal = hidden && !revealed && translation.lines.length > 0 && main.lines.length > 0;

  const mainSlot = (
    <View
      style={[
        s.slot,
        { minHeight: slotHeight(style, style.maxLines), justifyContent: above ? 'flex-start' : 'flex-end' },
      ]}
    >
      {mainText}
    </View>
  );
  const trSlot = (
    <View
      style={[
        s.slot,
        { minHeight: slotHeight(trStyle, trStyle.maxLines), justifyContent: above ? 'flex-end' : 'flex-start' },
      ]}
    >
      {showText ? (
        <SubtitleText
          lines={translation.lines}
          style={trStyle}
          forceItalic={translation.italic}
          testID="translation-text"
        />
      ) : offerReveal ? (
        <Pressable accessibilityRole="button" onPress={onReveal} hitSlop={10} style={s.reveal}>
          <Text style={s.revealText}>文A · Tap to show translation</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={s.wrap}>
      {above ? trSlot : mainSlot}
      {above ? mainSlot : trSlot}
    </View>
  );
}

const useS = createStyles((colors) => ({
  wrap: { alignSelf: 'stretch', gap: 10 },
  slot: { alignSelf: 'stretch', alignItems: 'center' },
  reveal: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  revealText: { color: colors.textFaint, fontFamily: fonts.bodyMedium, fontSize: 13 },
}));
