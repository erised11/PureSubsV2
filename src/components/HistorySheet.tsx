import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { LibraryItem } from '../store/libraryStore';
import { phraseFromCue, usePhrasesStore } from '../store/phrasesStore';
import { formatTimestamp } from '../subtitles/parse';
import { recentPairs, type TrackMapping } from '../subtitles/trackAlign';
import type { Cue } from '../subtitles/types';
import { createStyles, fonts, radius, useColors } from '../theme';
import { Sheet } from './Sheet';

const flat = (t: string) => t.replace(/\s*\n\s*/g, ' ');

/**
 * The last lines before `time`, each with its translation. The film can't be rewound from the phone,
 * so this is how to catch a line you missed. Newest at the bottom, next to your thumb.
 */
export function HistorySheet({
  visible,
  onClose,
  item,
  cues,
  translationCues,
  mapping,
  time,
}: {
  visible: boolean;
  onClose: () => void;
  item: LibraryItem;
  cues: Cue[];
  translationCues: Cue[] | null;
  mapping: TrackMapping;
  time: number;
}) {
  const s = useS();
  const colors = useColors();
  const phrases = usePhrasesStore((st) => st.phrases);
  const add = usePhrasesStore((st) => st.add);
  const remove = usePhrasesStore((st) => st.remove);
  // Newest first + inverted list = newest at the bottom, already scrolled into view.
  const pairs = visible ? recentPairs(cues, translationCues, mapping, time, 30).reverse() : [];

  return (
    <Sheet visible={visible} title="Recent lines" onClose={onClose}>
      <FlatList
        inverted
        data={pairs}
        keyExtractor={(p) => String(p.primary.index)}
        contentContainerStyle={s.list}
        ListEmptyComponent={
          // Inverted lists flip their children, so flip the empty state back.
          <Text style={[s.empty, { transform: [{ scaleY: -1 }] }]}>Lines you’ve seen will show up here.</Text>
        }
        renderItem={({ item: pair }) => {
          const text = flat(pair.primary.text);
          const saved = phrases.find((p) => p.libraryId === item.id && p.text === text && !p.word);
          const toggle = () => {
            Haptics.selectionAsync().catch(() => {});
            if (saved) remove(saved.id);
            else add(phraseFromCue(item, pair.primary, pair.secondary));
          };
          return (
            <View style={s.row}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={s.time}>{formatTimestamp(pair.primary.start)}</Text>
                <Text style={[s.main, pair.primary.italic && { fontStyle: 'italic' }]}>{text}</Text>
                {pair.secondary && <Text style={s.translation}>{flat(pair.secondary.text)}</Text>}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={saved ? 'Remove from phrases' : 'Save to phrases'}
                accessibilityState={{ selected: !!saved }}
                onPress={toggle}
                hitSlop={8}
                style={s.save}
              >
                <Ionicons
                  name={saved ? 'bookmark' : 'bookmark-outline'}
                  size={22}
                  color={saved ? colors.accent : colors.textMuted}
                />
              </Pressable>
            </View>
          );
        }}
      />
    </Sheet>
  );
}

const useS = createStyles((colors) => ({
  list: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  row: {
    flexDirection: 'row',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  time: { color: colors.textFaint, fontFamily: fonts.bodyMedium, fontSize: 11, fontVariant: ['tabular-nums'] },
  main: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 22 },
  translation: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  save: { paddingTop: 2 },
  empty: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, textAlign: 'center', marginTop: 40 },
}));
