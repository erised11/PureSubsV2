import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Pressable, Text, View } from 'react-native';
import {
  SCREEN_SWATCHES,
  STYLE_LIMITS,
  TRANSLATION_SCALE_LIMITS,
  useStyleStore,
  type SubtitlePosition,
} from '../store/styleStore';
import { createStyles, fonts, radius, useColors } from '../theme';
import { readableTextFor } from './StylePanel';
import { Chip } from './ui';

const SIZE_STEP = 2;
const SCALE_STEP = 0.05;

/**
 * The few style changes people make mid-film, in one compact block that leaves the subtitles
 * visible above it so every tap previews live. The full editor is one tap away.
 */
export function QuickStyleBar({ showTranslation, onMore }: { showTranslation: boolean; onMore: () => void }) {
  const s = useS();
  const colors = useColors();
  const style = useStyleStore((st) => st.style);
  const translation = useStyleStore((st) => st.translation);
  const update = useStyleStore((st) => st.update);
  const updateTranslation = useStyleStore((st) => st.updateTranslation);
  const tick = () => Haptics.selectionAsync().catch(() => {});

  return (
    <View style={s.wrap} testID="quick-style">
      <View style={s.steppers}>
        <Stepper
          label="Size"
          value={String(style.size)}
          canDown={style.size > STYLE_LIMITS.size.min}
          canUp={style.size < STYLE_LIMITS.size.max}
          onDown={() => (tick(), update({ size: style.size - SIZE_STEP }))}
          onUp={() => (tick(), update({ size: style.size + SIZE_STEP }))}
        />
        {showTranslation && (
          <Stepper
            label="Translation"
            value={`${Math.round(translation.sizeScale * 100)}%`}
            canDown={translation.sizeScale > TRANSLATION_SCALE_LIMITS.min + 1e-6}
            canUp={translation.sizeScale < TRANSLATION_SCALE_LIMITS.max - 1e-6}
            onDown={() => (tick(), updateTranslation({ sizeScale: translation.sizeScale - SCALE_STEP }))}
            onUp={() => (tick(), updateTranslation({ sizeScale: translation.sizeScale + SCALE_STEP }))}
          />
        )}
      </View>

      <View style={s.row}>
        {(['top', 'middle', 'bottom'] as SubtitlePosition[]).map((p) => (
          <Chip
            key={p}
            label={p[0].toUpperCase() + p.slice(1)}
            selected={style.position === p}
            onPress={() => update({ position: p })}
            style={s.flexChip}
          />
        ))}
        <Chip
          label="Highlight"
          selected={style.background}
          onPress={() => update({ background: !style.background })}
          style={s.flexChip}
        />
      </View>

      <View style={s.row}>
        <Text style={s.label}>Screen</Text>
        {SCREEN_SWATCHES.map((c) => {
          const on = style.screenColor.toLowerCase() === c.hex.toLowerCase();
          return (
            <Pressable
              key={c.hex}
              accessibilityRole="button"
              accessibilityLabel={`${c.name} screen`}
              accessibilityState={{ selected: on }}
              hitSlop={4}
              onPress={() =>
                update({ screenColor: c.hex, ...readableTextFor(style.color, style.screenColor, c.hex) })
              }
              style={[s.swatch, { backgroundColor: c.hex }, on && { borderColor: colors.accent, borderWidth: 3 }]}
            />
          );
        })}
        <Pressable accessibilityRole="button" onPress={onMore} style={s.more} hitSlop={6}>
          <Text style={s.moreText}>More</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textDim} />
        </Pressable>
      </View>
      <Text style={s.hint}>Tip: pinch the subtitles to resize them, even in full screen.</Text>
    </View>
  );
}

function Stepper(p: {
  label: string;
  value: string;
  canDown: boolean;
  canUp: boolean;
  onDown: () => void;
  onUp: () => void;
}) {
  const s = useS();
  const colors = useColors();
  const btn = (icon: 'remove' | 'add', enabled: boolean, onPress: () => void, a11y: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [s.stepBtn, (pressed || !enabled) && { opacity: enabled ? 0.6 : 0.3 }]}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
  return (
    <View style={s.stepper}>
      <Text style={s.label}>{p.label}</Text>
      <View style={s.stepRow}>
        {btn('remove', p.canDown, p.onDown, `Smaller ${p.label.toLowerCase()}`)}
        <Text style={s.stepValue} accessibilityLiveRegion="polite">
          {p.value}
        </Text>
        {btn('add', p.canUp, p.onUp, `Larger ${p.label.toLowerCase()}`)}
      </View>
    </View>
  );
}

const useS = createStyles((colors) => ({
  wrap: { gap: 12 },
  steppers: { flexDirection: 'row', gap: 12 },
  stepper: { flex: 1, gap: 6 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    padding: 4,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  stepValue: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flexChip: { flexGrow: 1, alignItems: 'center' },
  label: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 13 },
  swatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: colors.borderStrong },
  more: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 2, paddingVertical: 6 },
  moreText: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  hint: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
}));
