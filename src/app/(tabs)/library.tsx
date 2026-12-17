import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { importAndOpen } from '../../components/importAndOpen';
import { PhrasesList } from '../../components/PhrasesList';
import { AccountButton } from '../../components/HeaderButtons';
import { PosterArt, PosterCard } from '../../components/PosterCard';
import { Chip, EmptyState, GhostButton, IconButton, PrimaryButton } from '../../components/ui';
import { usePhrasesStore } from '../../store/phrasesStore';
import { favoriteList, useFavoritesStore } from '../../store/favoritesStore';
import { libraryOrder, useLibraryStore, type LibraryItem } from '../../store/libraryStore';
import { demoFor } from '../../subtitles/demo';
import { usePrefsStore } from '../../store/prefsStore';
import { addSubtitleToLibrary } from '../../subtitles/library';
import { formatTimestamp } from '../../subtitles/parse';
import { deleteSubtitleFile } from '../../subtitles/storage';
import { createStyles, fonts, radius, useColors } from '../../theme';

async function openDemo() {
  const { learningLanguage, nativeLanguage } = usePrefsStore.getState();
  const demo = demoFor(learningLanguage, nativeLanguage);
  const item = await addSubtitleToLibrary(demo.srt, demo.meta, demo.translation);
  router.push({ pathname: '/viewer/[id]', params: { id: item.id } });
}

export default function LibraryScreen() {
  const s = useS();
  const insets = useSafeAreaInsets();
  const items = libraryOrder(useLibraryStore((s) => s.items));
  const phraseCount = usePhrasesStore((st) => st.phrases.length);
  const learningMode = usePrefsStore((st) => st.learningMode);
  const favorites = favoriteList(useFavoritesStore((st) => st.titles));
  const [tabChoice, setTab] = useState<'titles' | 'favorites' | 'phrases'>('titles');
  // Phrases belong to language learning: hide them when it's off.
  const tab = tabChoice === 'phrases' && !learningMode ? 'titles' : tabChoice;

  return (
    <View style={[s.screen, { paddingTop: insets.top + 12 }]}>
      <View style={s.header}>
        <Text style={s.h1} accessibilityRole="header">
          Library
        </Text>
        <View style={s.headerButtons}>
          {tab === 'titles' && <IconButton icon="add" label="Import subtitle file" onPress={() => importAndOpen()} />}
          <AccountButton />
        </View>
      </View>
      <View style={s.tabs} accessibilityRole="tablist">
        <Chip label="Subtitles" selected={tab === 'titles'} onPress={() => setTab('titles')} />
        <Chip
          label={favorites.length ? `Favorites · ${favorites.length}` : 'Favorites'}
          selected={tab === 'favorites'}
          onPress={() => setTab('favorites')}
        />
        {learningMode && (
          <Chip
            label={phraseCount ? `Phrases · ${phraseCount}` : 'Phrases'}
            selected={tab === 'phrases'}
            onPress={() => setTab('phrases')}
          />
        )}
      </View>
      {tab === 'phrases' ? (
        <PhrasesList />
      ) : tab === 'favorites' ? (
        <FlatList
          key="favorites"
          data={favorites}
          numColumns={3}
          keyExtractor={(i) => `${i.type}-${i.id}`}
          renderItem={({ item }) => <PosterCard item={item} />}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={[s.list, { gap: 16 }]}
          ListEmptyComponent={
            <EmptyState
              icon="heart-outline"
              title="No favorites yet"
              body="Tap the heart on any movie or show to save it here."
            />
          }
        />
      ) : (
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
      )}
    </View>
  );
}

function Row({ item }: { item: LibraryItem }) {
  const s = useS();
  const colors = useColors();
  const remove = useLibraryStore((st) => st.remove);
  const setFavorite = useLibraryStore((st) => st.setFavorite);
  const pct = item.durationMs ? Math.min(1, item.positionMs / item.durationMs) : 0;
  const confirmDelete = () =>
    Alert.alert('Remove subtitles?', item.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          for (const uri of [item.fileUri, item.secondary?.fileUri]) {
            try {
              if (uri) deleteSubtitleFile(uri);
            } catch {}
          }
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
          {item.secondary ? ` + ${(item.secondary.language || '?').toUpperCase()}` : ''}
        </Text>
        <View style={s.track}>
          <View style={[s.fill, { width: `${pct * 100}%` }]} />
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={item.favorite ? `Unstar ${item.title}` : `Star ${item.title}`}
        accessibilityState={{ selected: !!item.favorite }}
        onPress={() => setFavorite(item.id, !item.favorite)}
        hitSlop={10}
      >
        <Ionicons
          name={item.favorite ? 'star' : 'star-outline'}
          size={20}
          color={item.favorite ? colors.accent : colors.textFaint}
        />
      </Pressable>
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

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8 },
  list: { padding: 20, gap: 10 },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 20, paddingTop: 14 },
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
}));
