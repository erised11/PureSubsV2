import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  activePreset,
  allPresets,
  BOX_SWATCHES,
  COLOR_SWATCHES,
  SCREEN_SWATCHES,
  STYLE_LIMITS,
  useStyleStore,
  type StylePreset,
  type SubtitlePosition,
} from '../store/styleStore';
import { isLightColor } from '../utils/color';
import { createStyles, fonts, radius, useColors } from '../theme';
import { ColorPicker } from './ColorPicker';
import { FontPicker } from './FontPicker';
import { Sheet } from './Sheet';
import { Chip } from './ui';

/** Slider value 17 means "no word limit" (stored as 0). */
const WORDS_ALL = STYLE_LIMITS.maxWords.max + 1;

export function StylePanel() {
  const s = useS();
  const style = useStyleStore((s) => s.style);
  const update = useStyleStore((s) => s.update);
  const reset = useStyleStore((s) => s.reset);
  const [colorOpen, setColorOpen] = useState(false);
  const isCustomColor = !COLOR_SWATCHES.some((c) => c.hex.toLowerCase() === style.color.toLowerCase());

  return (
    <View style={s.panel}>
      <Presets />

      <Row label="Font">
        <FontPicker value={style.font} onChange={(font) => update({ font })} />
      </Row>

      <SliderRow
        label="Size"
        value={style.size}
        display={String(style.size)}
        min={STYLE_LIMITS.size.min}
        max={STYLE_LIMITS.size.max}
        onChange={(v) => update({ size: v })}
      />

      <SliderRow
        label="Words"
        value={style.maxWords === 0 ? WORDS_ALL : style.maxWords}
        display={style.maxWords === 0 ? 'All' : String(style.maxWords)}
        min={1}
        max={WORDS_ALL}
        onChange={(v) => update({ maxWords: v >= WORDS_ALL ? 0 : v })}
      />

      <Row label="Lines">
        <View style={s.segment}>
          {[1, 2, 3, 4].map((n) => (
            <Chip
              key={n}
              label={String(n)}
              selected={style.maxLines === n}
              onPress={() => update({ maxLines: n })}
              style={s.segChip}
            />
          ))}
        </View>
      </Row>

      <Row label="Color">
        <View style={s.swatches}>
          {COLOR_SWATCHES.map((c) => {
            const on = style.color.toLowerCase() === c.hex.toLowerCase();
            return (
              <Pressable
                key={c.hex}
                accessibilityRole="button"
                accessibilityLabel={`${c.name} text`}
                accessibilityState={{ selected: on }}
                onPress={() => update({ color: c.hex })}
                style={[s.swatch, { backgroundColor: c.hex }, on && s.swatchOn]}
              />
            );
          })}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Custom color"
            accessibilityState={{ selected: isCustomColor }}
            onPress={() => setColorOpen(true)}
            style={[s.swatch, s.customSwatch, isCustomColor && s.swatchOn]}
          >
            {isCustomColor ? (
              <View style={[StyleSheet.absoluteFill, { backgroundColor: style.color }]} />
            ) : (
              <LinearGradient
                colors={['#FF4D4D', '#FFD84D', '#4DFF88', '#4DC3FF', '#B44DFF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            )}
            <Ionicons name="color-palette" size={14} color="#FFFFFF" style={s.paletteIcon} />
          </Pressable>
        </View>
      </Row>

      <View style={s.toggles}>
        <Toggle label="B" bold on={style.bold} onPress={() => update({ bold: !style.bold })} a11y="Bold" />
        <Toggle label="I" italic on={style.italic} onPress={() => update({ italic: !style.italic })} a11y="Italic" />
        <Toggle label="Shadow" on={style.shadow} onPress={() => update({ shadow: !style.shadow })} />
        <Toggle
          label="Highlight"
          a11y="Highlight behind the text"
          on={style.background}
          onPress={() => update({ background: !style.background })}
        />
      </View>

      {style.background && (
        <Row label="Highlight">
          <Swatches
            options={BOX_SWATCHES}
            value={style.boxColor}
            onChange={(boxColor) => update({ boxColor })}
            a11ySuffix="highlight"
          />
        </Row>
      )}

      <Row label="Screen">
        <Swatches
          options={SCREEN_SWATCHES}
          value={style.screenColor}
          onChange={(screenColor) =>
            // Keep the text readable: switching between a dark and a light screen flips white/ink text.
            update({ screenColor, ...readableTextFor(style.color, style.screenColor, screenColor) })
          }
          a11ySuffix="screen"
        />
      </Row>

      <Row label="Position">
        <View style={s.segment}>
          {(['top', 'middle', 'bottom'] as SubtitlePosition[]).map((p) => (
            <Chip
              key={p}
              label={p[0].toUpperCase() + p.slice(1)}
              selected={style.position === p}
              onPress={() => update({ position: p })}
              style={s.segChip}
            />
          ))}
        </View>
      </Row>

      <Pressable accessibilityRole="button" onPress={reset} style={s.reset} hitSlop={8}>
        <Text style={s.resetText}>Reset to defaults</Text>
      </Pressable>

      <Sheet visible={colorOpen} title="Custom color" onClose={() => setColorOpen(false)}>
        <View style={{ paddingHorizontal: 20 }}>
          <ColorPicker value={style.color} onChange={(color) => update({ color })} />
        </View>
      </Sheet>
    </View>
  );
}

/** When the screen flips between dark and light, swap the default white text for ink (and back). */
export function readableTextFor(text: string, from: string, to: string): { color?: string; shadow?: boolean } {
  const wasLight = isLightColor(from);
  const nowLight = isLightColor(to);
  if (wasLight === nowLight) return {};
  if (nowLight && isLightColor(text)) return { color: '#16151A', shadow: false };
  if (!nowLight && !isLightColor(text)) return { color: '#FFFFFF', shadow: true };
  return {};
}

function Swatches({
  options,
  value,
  onChange,
  a11ySuffix,
}: {
  options: readonly { name: string; hex: string }[];
  value: string;
  onChange: (hex: string) => void;
  a11ySuffix: string;
}) {
  const s = useS();
  return (
    <View style={s.swatches}>
      {options.map((c) => {
        const on = value.toLowerCase() === c.hex.toLowerCase();
        return (
          <Pressable
            key={c.hex}
            accessibilityRole="button"
            accessibilityLabel={`${c.name} ${a11ySuffix}`}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(c.hex)}
            style={[s.swatch, s.swatchOutlined, { backgroundColor: c.hex }, on && s.swatchOn]}
          />
        );
      })}
    </View>
  );
}

function Presets() {
  const s = useS();
  const colors = useColors();
  const style = useStyleStore((s) => s.style);
  const userPresets = useStyleStore((s) => s.presets);
  const applyPreset = useStyleStore((s) => s.applyPreset);
  const savePreset = useStyleStore((s) => s.savePreset);
  const deletePreset = useStyleStore((s) => s.deletePreset);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const active = activePreset(style, userPresets);

  const confirmDelete = (p: StylePreset) =>
    Alert.alert(`Delete “${p.name}”?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deletePreset(p.id) },
    ]);

  const save = () => {
    savePreset(name);
    setName('');
    setNaming(false);
  };

  return (
    <View style={{ gap: 10 }}>
      <View style={s.presetHeader}>
        <Text style={s.rowLabel}>Presets</Text>
        {!naming && (
          <Pressable accessibilityRole="button" onPress={() => setNaming(true)} hitSlop={8} style={s.saveLink}>
            <Ionicons name="add-circle-outline" size={16} color={colors.accent} />
            <Text style={s.saveLinkText}>Save current</Text>
          </Pressable>
        )}
      </View>
      {naming && (
        <View style={s.nameRow}>
          <TextInput
            accessibilityLabel="Preset name"
            autoFocus
            placeholder="Preset name"
            placeholderTextColor={colors.textFaint}
            value={name}
            onChangeText={setName}
            onSubmitEditing={save}
            returnKeyType="done"
            style={s.nameInput}
          />
          <Pressable accessibilityRole="button" onPress={save} style={s.nameSave}>
            <Text style={s.nameSaveText}>Save</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel"
            onPress={() => setNaming(false)}
            hitSlop={8}
          >
            <Ionicons name="close" size={20} color={colors.textMuted} />
          </Pressable>
        </View>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {allPresets(userPresets).map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityState={{ selected: active?.id === p.id }}
            accessibilityHint={p.builtIn ? undefined : 'Long press to delete'}
            onPress={() => applyPreset(p.id)}
            onLongPress={p.builtIn ? undefined : () => confirmDelete(p)}
            style={[s.preset, active?.id === p.id && s.presetOn]}
          >
            <View style={[s.presetDot, { backgroundColor: p.style.color }]} />
            <Text style={[s.presetText, active?.id === p.id && { color: colors.text }]}>{p.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {userPresets.length > 0 && <Text style={s.hintText}>Long-press one of your presets to delete it.</Text>}
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  const s = useS();
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

function SliderRow({
  label,
  value,
  display,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Row label={label}>
      <View style={s.sliderRow}>
        <Slider
          accessibilityLabel={label}
          style={{ flex: 1, height: 36 }}
          minimumValue={min}
          maximumValue={max}
          step={1}
          value={value}
          onValueChange={onChange}
          minimumTrackTintColor={colors.accent}
          maximumTrackTintColor={colors.borderStrong}
          thumbTintColor={colors.text}
        />
        <Text style={s.sliderValue}>{display}</Text>
      </View>
    </Row>
  );
}

function Toggle({
  label,
  on,
  onPress,
  bold,
  italic,
  a11y,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  bold?: boolean;
  italic?: boolean;
  a11y?: string;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={a11y ?? label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[s.toggle, on && s.toggleOn]}
    >
      <Text
        style={[
          s.toggleText,
          bold && { fontFamily: fonts.bodyBold },
          italic && { fontFamily: 'Inter_400Regular_Italic' },
          on && { color: colors.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  panel: { gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLabel: { width: 64, color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 13 },
  segment: { flexDirection: 'row', gap: 6 },
  segChip: { flex: 1, height: 36, paddingHorizontal: 0, borderRadius: radius.sm },
  sliderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sliderValue: { width: 32, textAlign: 'right', color: colors.text, fontFamily: fonts.bodySemi, fontSize: 14 },
  swatches: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  swatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: colors.surface },
  swatchOn: { borderColor: colors.accent },
  swatchOutlined: { borderColor: colors.borderStrong },
  customSwatch: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  paletteIcon: { textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 2 },
  toggles: { flexDirection: 'row', gap: 6 },
  toggle: {
    flex: 1,
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  toggleOn: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  toggleText: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 15 },
  reset: { alignSelf: 'center', paddingVertical: 4 },
  resetText: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 13 },
  presetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  saveLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  saveLinkText: { color: colors.accent, fontFamily: fonts.bodySemi, fontSize: 13 },
  preset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  presetOn: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  presetDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  presetText: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  hintText: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  nameInput: {
    flex: 1,
    height: 42,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 12,
    color: colors.text,
    fontFamily: fonts.bodyMedium,
    fontSize: 15,
  },
  nameSave: {
    height: 42,
    paddingHorizontal: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    justifyContent: 'center',
  },
  nameSaveText: { color: colors.accentInk, fontFamily: fonts.bodyBold, fontSize: 14 },
}));
