import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { searchLanguages } from '../subtitles/languages';
import { colors, fonts, radius } from '../theme';
import { Sheet } from './Sheet';

export function LanguageSheet({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string;
  onSelect: (code: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const results = searchLanguages(query);
  const close = () => {
    setQuery('');
    onClose();
  };

  return (
    <Sheet visible={visible} title="Subtitle language" onClose={close}>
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
        keyExtractor={(l) => l.code}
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
                {item.native !== item.name && <Text style={s.native}>{item.native}</Text>}
              </View>
              {selected && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
            </Pressable>
          );
        }}
      />
    </Sheet>
  );
}

const s = StyleSheet.create({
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
  name: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  native: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, marginTop: 2 },
  empty: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, textAlign: 'center', marginTop: 24 },
});
