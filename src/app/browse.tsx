import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  discoverInLanguage,
  genres,
  trendingPage,
  type DiscoverSort,
  type MediaType,
  type TitleSummary,
} from '../api/tmdb';
import { PageHeader } from '../components/PageHeader';
import { PosterCard } from '../components/PosterCard';
import { Chip, EmptyState } from '../components/ui';
import { favoriteList, useFavoritesStore } from '../store/favoritesStore';
import { languageName } from '../subtitles/languages';
import { createStyles, fonts, useColors } from '../theme';

const SORTS: { id: DiscoverSort; label: string }[] = [
  { id: 'popular', label: 'Popular' },
  { id: 'top', label: 'Top rated' },
  { id: 'new', label: 'Newest' },
];

/**
 * "See all" for a Discover rail.
 * kind=language: titles made in `lang`, with sort and genre filters and a movies/TV switch.
 * kind=trending: this week's trending `type`. kind=favorites: the user's saved titles.
 */
export default function BrowseScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kind: string; type?: string; lang?: string }>();
  const kind = params.kind === 'trending' || params.kind === 'favorites' ? params.kind : 'language';
  const lang = params.lang ?? 'en';
  const [type, setType] = useState<MediaType>(params.type === 'tv' ? 'tv' : 'movie');
  const [sort, setSort] = useState<DiscoverSort>('popular');
  const [genreId, setGenreId] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const columns = Math.max(3, Math.floor((width - 40) / 124));

  const genreList = useQuery({ queryKey: ['genres', type], queryFn: () => genres(type), enabled: kind === 'language' });
  const pages = useInfiniteQuery({
    queryKey: ['browse', kind, type, lang, sort, genreId],
    queryFn: ({ pageParam }) =>
      kind === 'trending'
        ? trendingPage(type, pageParam)
        : discoverInLanguage(type, lang, { sort, genreId, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < Math.min(last.totalPages, 50) ? last.page + 1 : undefined),
    enabled: kind !== 'favorites',
  });
  const favorites = favoriteList(useFavoritesStore((st) => st.titles));

  const items: TitleSummary[] =
    kind === 'favorites'
      ? favorites
      : // Pages can overlap when popularity shifts between requests: drop repeats.
        [...new Map((pages.data?.pages.flatMap((p) => p.results) ?? []).map((r) => [`${r.type}-${r.id}`, r])).values()];

  const title =
    kind === 'favorites'
      ? 'Favorites'
      : kind === 'trending'
        ? `Trending ${type === 'tv' ? 'TV' : 'movies'}`
        : `${languageName(lang)} ${type === 'tv' ? 'TV' : 'films'}`;

  const filters =
    kind === 'language' ? (
      <View style={{ gap: 10, paddingBottom: 12 }}>
        <View style={s.row}>
          <Chip label="Films" selected={type === 'movie'} onPress={() => (setType('movie'), setGenreId(null))} />
          <Chip label="TV" selected={type === 'tv'} onPress={() => (setType('tv'), setGenreId(null))} />
          <View style={s.sep} />
          {SORTS.map((o) => (
            <Chip key={o.id} label={o.label} selected={sort === o.id} onPress={() => setSort(o.id)} />
          ))}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.genres}>
          <Chip label="All genres" selected={genreId === null} onPress={() => setGenreId(null)} />
          {(genreList.data ?? []).map((g) => (
            <Chip key={g.id} label={g.name} selected={genreId === g.id} onPress={() => setGenreId(g.id)} />
          ))}
        </ScrollView>
      </View>
    ) : undefined;

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <PageHeader title={title} />
      <FlatList
        key={columns}
        data={items}
        numColumns={columns}
        keyExtractor={(i) => `${i.type}-${i.id}`}
        renderItem={({ item }) => <PosterCard item={item} />}
        ListHeaderComponent={filters}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={[s.list, { paddingBottom: insets.bottom + 24 }]}
        onEndReachedThreshold={0.6}
        onEndReached={() => pages.hasNextPage && !pages.isFetchingNextPage && pages.fetchNextPage()}
        ListFooterComponent={
          pages.isFetching ? <ActivityIndicator color={colors.accent} style={{ marginVertical: 24 }} /> : undefined
        }
        ListEmptyComponent={
          kind === 'favorites' ? (
            <EmptyState
              icon="heart-outline"
              title="No favorites yet"
              body="Tap the heart on any movie or show to keep it here."
            />
          ) : pages.isError ? (
            <EmptyState icon="cloud-offline-outline" title="Couldn’t load titles" body="Check your connection." />
          ) : !pages.isFetching ? (
            <Text style={s.empty}>Nothing matches these filters.</Text>
          ) : undefined
        }
      />
    </View>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  list: { paddingHorizontal: 20, gap: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  sep: { width: 1, height: 24, backgroundColor: colors.borderStrong, marginHorizontal: 2 },
  genres: { gap: 8 },
  empty: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, textAlign: 'center', marginTop: 32 },
}));
