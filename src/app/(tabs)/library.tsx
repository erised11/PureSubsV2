import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { importAndOpen } from '../../components/importAndOpen';
import { PosterArt } from '../../components/PosterCard';
import { EmptyState, GhostButton, IconButton, PrimaryButton } from '../../components/ui';
import { sortedItems, useLibraryStore, type LibraryItem } from '../../store/libraryStore';
import { DEMO_META, DEMO_SRT } from '../../subtitles/demo';
import { addSubtitleToLibrary } from '../../subtitles/library';
import { formatTimestamp } from '../../subtitles/parse';
import { deleteSubtitleFile } from '../../subtitles/storage';
import { colors, fonts, radius } from '../../theme';

async function openDemo() {
  const item = await addSubtitleToLibrary(DEMO_SRT, DEMO_META);
  router.push({ pathname: '/viewer/[id]', params: { id: item.id } });
}

export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const items = sortedItems(useLibraryStore((s) => s.items));

  return (
    <View style={[s.screen, { paddingTop: insets.top + 12 }]}>
      <View style={s.header}>
        <Text style={s.h1} accessibilityRole="header">
          Library
        </Text>
        <IconButton icon="add" label="Import subtitle file" onPress={() => importAndOpen()} />
      </View>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => <Row item={item} />}
        contentContainerStyle={s.list}
        ListEmptyComponent={
          <EmptyState
            icon="bookmark-outline"
            title="Nothing here yet"
            body="Subtitles you download or import are saved here and work offline, even in a theater."
          >
            <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 6 }}>
              <PrimaryButton label="Try the demo" icon="play" onPress={openDemo} />
              <GhostButton label="Import .srt file" icon="document-text-outline" onPress={() => importAndOpen()} />
            </View>
          </EmptyState>
        }
      />
    </View>
  );
}

function Row({ item }: { item: LibraryItem }) {
  const remove = useLibraryStore((st) => st.remove);
  const pct = item.durationMs ? Math.min(1, item.positionMs / item.durationMs) : 0;
  const confirmDelete = () =>
    Alert.alert('Remove subtitles?', item.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          try {
            deleteSubtitleFile(item.fileUri);
          } catch {}
          remove(item.id);
        },
      },
    ]);

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/viewer/[id]', params: { id: item.id } })}
      onLongPress={confirmDelete}
      style={s.row}
    >
      <PosterArt path={item.posterPath ?? null} title={item.title} width={58} height={86} />
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={s.title} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={s.meta} numberOfLines={1}>
          {item.subtitle ?? item.release}
        </Text>
        <Text style={s.meta}>
          {pct > 0.01 ? `${formatTimestamp(item.positionMs)} of ${formatTimestamp(item.durationMs)}` : 'Not started'}
          {item.language ? ` · ${item.language.toUpperCase()}` : ''}
        </Text>
        <View style={s.track}>
          <View style={[s.fill, { width: `${pct * 100}%` }]} />
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.title}`}
        onPress={confirmDelete}
        hitSlop={10}
      >
        <Ionicons name="trash-outline" size={20} color={colors.textFaint} />
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8 },
  list: { padding: 20, gap: 10 },
  row: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'center',
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  title: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  meta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.borderStrong, marginTop: 2 },
  fill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
});
