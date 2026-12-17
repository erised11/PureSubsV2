import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { searchLanguages } from '../subtitles/languages';
import { withAlpha } from '../utils/color';
import { createStyles, fonts, radius, useColors } from '../theme';
import { Sheet } from './Sheet';

const NONE = { code: '', name: '', native: '' };

export function LanguageSheet({
  visible,
  value,
  onSelect,
  onClose,
  title = 'Subtitle language',
  noneLabel,
  exclude,
  original,
}: {
  visible: boolean;
  value: string;
  onSelect: (code: string) => void;
  onClose: () => void;
  title?: string;
  /** When set, a first row with this label selects '' (e.g. "No translation"). */
  noneLabel?: string;
  /** A language that can't be picked here (e.g. the one being learned, when choosing a translation). */
  exclude?: string;
  /** The film's original audio language: marked and listed first. */
  original?: string;
}) {
  const s = useS();
  const colors = useColors();
  const [query, setQuery] = useState('');
  const found = searchLanguages(query).filter((l) => l.code !== exclude);
  // The film's own language first: it's what you hear, so it's usually the one you want.
  const matches = original
    ? [...found.filter((l) => l.code === original), ...found.filter((l) => l.code !== original)]
    : found;
  const results = noneLabel && !query.trim() ? [{ ...NONE, name: noneLabel }, ...matches] : matches;
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Sheet visible={visible} title={title} onClose={close}>
      <View style={s.searchBox}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          accessibilityLabel="Search languages"
          autoFocus
          value={query}
          onChangeText={setQuery}
          placeholder="Search languages"
          placeholderTextColor={colors.textFaint}
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={s.input}
        />
      </View>
      <FlatList
        data={results}
        keyExtractor={(l) => l.code || 'none'}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}
        ListEmptyComponent={<Text style={s.empty}>No languages match “{query}”.</Text>}
        renderItem={({ item }) => {
          const selected = item.code === value;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                onSelect(item.code);
                close();
              }}
              style={[s.row, selected && s.rowOn]}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.name}>{item.name}</Text>
                {!!item.native && item.native !== item.name && <Text style={s.native}>{item.native}</Text>}
              </View>
              {!!original && item.code === original && (
                <View style={s.originalTag}>
                  <Ionicons name="volume-medium" size={12} color={colors.success} />
                  <Text style={s.originalText}>Original audio</Text>
                </View>
              )}
              {selected && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
            </Pressable>
          );
        }}
      />
    </Sheet>
  );
}

const useS = createStyles((colors) => ({
  searchBox: {
    marginHorizontal: 16,
    marginBottom: 12,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  input: { flex: 1, height: '100%', color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.md,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowOn: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  originalTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: withAlpha(colors.success, 0.14),
    marginRight: 8,
  },
  originalText: { color: colors.success, fontFamily: fonts.bodySemi, fontSize: 11 },
  name: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  native: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  empty: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, textAlign: 'center', marginTop: 24 },
}));
