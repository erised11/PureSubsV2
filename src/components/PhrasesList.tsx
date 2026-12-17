import Ionicons from '@expo/vector-icons/Ionicons';
import { File, Paths } from 'expo-file-system';
import { router } from 'expo-router';
import { useState, type ReactElement } from 'react';
import { Alert, FlatList, Pressable, Share, Text, TextInput, View } from 'react-native';
import { phrasesToCsv, searchPhrases, usePhrasesStore, type Phrase } from '../store/phrasesStore';
import { useLibraryStore } from '../store/libraryStore';
import { formatTimestamp } from '../subtitles/parse';
import { createStyles, fonts, radius, useColors } from '../theme';
import { EmptyState } from './ui';

/** Write the phrases to a CSV file and open the share sheet (Files, AirDrop, Anki…). */
export async function exportPhrases(phrases: Phrase[]) {
  const file = new File(Paths.cache, `PureSubs phrases ${new Date().toISOString().slice(0, 10)}.csv`);
  // Same as storage.ts: write() creates or replaces the file.
  await file.write(phrasesToCsv(phrases));
  await Share.share({ url: file.uri, title: 'PureSubs phrases' });
}

export function PhrasesList({ header }: { header?: ReactElement }) {
  const s = useS();
  const colors = useColors();
  const phrases = usePhrasesStore((st) => st.phrases);
  const remove = usePhrasesStore((st) => st.remove);
  const [query, setQuery] = useState('');
  const shown = searchPhrases(phrases, query);

  const doExport = () =>
    exportPhrases(phrases).catch((e: unknown) =>
      Alert.alert('Couldn’t export', e instanceof Error ? e.message : 'Please try again.'),
    );

  return (
    <FlatList
      data={shown}
      keyExtractor={(p) => p.id}
      contentContainerStyle={s.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View style={{ gap: 10 }}>
          {header}
          {phrases.length > 0 && (
            <View style={s.toolbar}>
              <View style={s.search}>
                <Ionicons name="search" size={16} color={colors.textMuted} />
                <TextInput
                  accessibilityLabel="Search phrases"
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search phrases"
                  placeholderTextColor={colors.textFaint}
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                  style={s.input}
                />
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Export as CSV"
                onPress={doExport}
                style={s.export}
              >
                <Ionicons name="share-outline" size={18} color={colors.text} />
              </Pressable>
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        phrases.length === 0 ? (
          <EmptyState
            icon="chatbox-ellipses-outline"
            title="No phrases yet"
            body="While watching, press and hold a line, tap a word, or use Recent lines to save it here. Export them to flashcards any time."
          />
        ) : (
          <Text style={s.none}>No phrases match “{query}”.</Text>
        )
      }
      renderItem={({ item: p }) => <PhraseRow phrase={p} onRemove={() => remove(p.id)} />}
    />
  );
}

function PhraseRow({ phrase: p, onRemove }: { phrase: Phrase; onRemove: () => void }) {
  const s = useS();
  const colors = useColors();
  const inLibrary = useLibraryStore((st) => !!st.items[p.libraryId]);
  const confirmRemove = () =>
    Alert.alert('Delete this phrase?', p.word ?? p.text, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: onRemove },
    ]);
  return (
    <View style={s.row}>
      <View style={{ flex: 1, gap: 4 }}>
        {p.word && (
          <Text style={s.word}>
            {p.word}
            {p.wordTranslation ? <Text style={s.wordTr}> · {p.wordTranslation}</Text> : null}
          </Text>
        )}
        <Text style={p.word ? s.lineSmall : s.line}>{p.text}</Text>
        {p.translation ? <Text style={s.translation}>{p.translation}</Text> : null}
        <View style={s.metaRow}>
          <Text style={s.meta} numberOfLines={1}>
            {p.title} · {formatTimestamp(p.timeMs)}
          </Text>
        </View>
      </View>
      <View style={{ gap: 14, alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Delete phrase" onPress={confirmRemove} hitSlop={8}>
          <Ionicons name="trash-outline" size={18} color={colors.textFaint} />
        </Pressable>
        {inLibrary && (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${p.title}`}
            onPress={() => router.push({ pathname: '/viewer/[id]', params: { id: p.libraryId } })}
            hitSlop={8}
          >
            <Ionicons name="play-circle-outline" size={20} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const useS = createStyles((colors) => ({
  list: { padding: 20, gap: 10, flexGrow: 1 },
  toolbar: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  search: {
    flex: 1,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  input: { flex: 1, height: '100%', color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 15 },
  export: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  word: { color: colors.accentBright, fontFamily: fonts.display, fontSize: 18 },
  wordTr: { color: colors.textDim, fontFamily: fonts.bodyMedium, fontSize: 15 },
  line: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22 },
  lineSmall: { color: colors.textDim, fontFamily: fonts.bodyMedium, fontSize: 14, lineHeight: 20 },
  translation: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  metaRow: { flexDirection: 'row', marginTop: 2 },
  meta: { flex: 1, color: colors.textFaint, fontFamily: fonts.body, fontSize: 11 },
  none: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, textAlign: 'center', marginTop: 24 },
}));
