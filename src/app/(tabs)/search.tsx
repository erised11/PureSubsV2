import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { searchTitles, type TitleSummary } from '../../api/tmdb';
import { openTitle, PosterArt } from '../../components/PosterCard';
import { Chip, EmptyState, Skeleton } from '../../components/ui';
import { AccountButton } from '../../components/HeaderButtons';
import { importAndOpen } from '../../components/importAndOpen';
import { createStyles, fonts, radius, useColors } from '../../theme';

type Filter = 'all' | 'movie' | 'tv';

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export default function SearchScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const query = useDebounced(text.trim(), 350);
  const results = useQuery({
    queryKey: ['search', query],
    queryFn: () => searchTitles(query),
    enabled: query.length > 1,
  });
  const data = (results.data ?? []).filter((r) => filter === 'all' || r.type === filter);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 12 }]}>
      <View style={s.top}>
        <View style={s.titleRow}>
          <Text style={s.h1} accessibilityRole="header">
            Search
          </Text>
          <AccountButton />
        </View>
        <View style={s.inputBox}>
          <Ionicons name="search" size={20} color={colors.textMuted} />
          <TextInput
            accessibilityLabel="Search movies and shows"
            value={text}
            onChangeText={setText}
            placeholder="Movies, shows…"
            placeholderTextColor={colors.textFaint}
            style={s.input}
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
        </View>
        <View style={s.chips}>
          {(
            [
              ['all', 'All'],
              ['movie', 'Movies'],
              ['tv', 'TV'],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <Chip key={id} label={label} selected={filter === id} onPress={() => setFilter(id)} />
          ))}
        </View>
      </View>

      <FlatList
        data={data}
        keyExtractor={(i) => `${i.type}-${i.id}`}
        renderItem={({ item }) => <ResultRow item={item} />}
        contentContainerStyle={s.list}
        ItemSeparatorComponent={Gap}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          query.length > 1 && results.isSuccess ? (
            <Text style={s.count}>
              {data.length} result{data.length === 1 ? '' : 's'} for “{query}”
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          results.isFetching ? (
            <View style={{ gap: 10 }}>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} style={{ height: 106, borderRadius: radius.lg }} />
              ))}
            </View>
          ) : results.isError ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Search failed"
              body="Check your connection and try again."
            />
          ) : query.length > 1 ? (
            <EmptyState
              icon="film-outline"
              title="No matches"
              body="Try a different spelling, or import your own file."
            />
          ) : (
            <EmptyState
              icon="sparkles-outline"
              title="Find any movie or show"
              body="Search by title, then pick a subtitle file."
            />
          )
        }
        ListFooterComponent={
          <Pressable accessibilityRole="button" onPress={() => importAndOpen()} style={s.import}>
            <Ionicons name="document-text-outline" size={22} color={colors.textMuted} />
            <Text style={s.importText}>Can’t find it? Import your own .srt or .vtt file from Files.</Text>
          </Pressable>
        }
      />
    </View>
  );
}

const Gap = () => <View style={{ height: 12 }} />;

function ResultRow({ item }: { item: TitleSummary }) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${item.title}${item.year ? `, ${item.year}` : ''}, ${item.type === 'movie' ? 'movie' : 'TV show'}`}
      onPress={() => openTitle(item)}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surfaceRaised }]}
    >
      <PosterArt path={item.posterPath} title={item.title} width={68} height={102} />
      <View style={s.rowBody}>
        <Text style={s.rowTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={s.rowMeta}>
          {[item.year, item.type === 'movie' ? 'Movie' : 'TV series'].filter(Boolean).join(' · ')}
        </Text>
        {item.overview ? (
          <Text style={s.rowOverview} numberOfLines={2}>
            {item.overview}
          </Text>
        ) : null}
      </View>
      <View style={s.rowSide}>
        {item.rating > 0 ? (
          <View style={s.rating}>
            <Ionicons name="star" size={11} color={colors.accentBright} />
            <Text style={s.ratingText}>{item.rating.toFixed(1)}</Text>
          </View>
        ) : null}
        <Text style={s.kind}>{item.type === 'movie' ? 'MOVIE' : 'TV'}</Text>
      </View>
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: 20, gap: 14, paddingBottom: 8 },
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8 },
  inputBox: {
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  input: { flex: 1, color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 16, height: '100%' },
  chips: { flexDirection: 'row', gap: 8 },
  list: { padding: 20, paddingTop: 8 },
  count: {
    color: colors.textMuted,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  row: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  rowBody: { flex: 1, gap: 4, paddingTop: 2 },
  rowTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 17, lineHeight: 21 },
  rowMeta: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 13 },
  rowOverview: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12, lineHeight: 17, marginTop: 2 },
  rowSide: { alignItems: 'flex-end', gap: 8, paddingTop: 2 },
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  ratingText: { color: colors.text, fontFamily: fonts.bodyBold, fontSize: 12 },
  kind: {
    color: colors.accentBright,
    backgroundColor: colors.accentTint,
    fontFamily: fonts.bodyBold,
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: 'hidden',
  },
  import: {
    marginTop: 12,
    padding: 16,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  importText: { flex: 1, color: colors.textDim, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
}));
