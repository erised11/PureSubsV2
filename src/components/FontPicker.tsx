import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';
import {
  FONT_CATEGORIES,
  getFont,
  loadFontPreviews,
  loadSubtitleFont,
  previewStyleFor,
  SUBTITLE_FONTS,
} from '../subtitles/fonts';
import { createStyles, fonts, radius, useColors } from '../theme';
import { Sheet } from './Sheet';

const SECTIONS = FONT_CATEGORIES.map((title) => ({
  title,
  data: Object.keys(SUBTITLE_FONTS).filter((k) => SUBTITLE_FONTS[k].category === title),
})).filter((s) => s.data.length);

/** A dropdown-style field that opens a sheet listing every font, each previewed in its own face. */
export function FontPicker({ value, onChange }: { value: string; onChange: (key: string) => void }) {
  const s = useS();
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const [, setPreviewsReady] = useState(false);
  const [loading, setLoading] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    loadFontPreviews()
      .then(() => setPreviewsReady(true))
      .catch(() => {});
  }, [open]);

  const choose = async (key: string) => {
    setLoading(key);
    try {
      await loadSubtitleFont(key);
      onChange(key);
      setOpen(false);
    } catch {
      // Keep the sheet open; the row stays selectable.
    } finally {
      setLoading(null);
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Font: ${getFont(value).label}. Change font`}
        onPress={() => setOpen(true)}
        style={s.field}
      >
        <Text style={[s.fieldText, previewStyleFor(value)]} numberOfLines={1}>
          {getFont(value).label}
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </Pressable>

      <Sheet visible={open} title="Font" onClose={() => setOpen(false)}>
        <SectionList
          sections={SECTIONS}
          keyExtractor={(k) => k}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
          renderSectionHeader={({ section }) => <Text style={s.section}>{section.title}</Text>}
          renderItem={({ item }) => {
            const selected = item === value;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={SUBTITLE_FONTS[item].label}
                onPress={() => choose(item)}
                style={[s.row, selected && s.rowOn]}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.rowLabel}>{SUBTITLE_FONTS[item].label}</Text>
                  <Text style={[s.sample, previewStyleFor(item)]} numberOfLines={1}>
                    The quick brown fox jumps
                  </Text>
                </View>
                {loading === item ? (
                  <Text style={s.rowLabel}>…</Text>
                ) : selected ? (
                  <Ionicons name="checkmark-circle" size={22} color={colors.accent} />
                ) : null}
              </Pressable>
            );
          }}
        />
      </Sheet>
    </>
  );
}

const useS = createStyles((colors) => ({
  field: {
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  fieldText: { flex: 1, color: colors.text, fontSize: 16 },
  section: {
    color: colors.textMuted,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: 18,
    marginBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowOn: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  rowLabel: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 12 },
  sample: { color: colors.text, fontSize: 20 },
}));
