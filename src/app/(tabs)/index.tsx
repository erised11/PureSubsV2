import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { imageUrl, popularInLanguage, trending, type TitleSummary } from '../../api/tmdb';
import { openTitle, PosterArt, PosterCard, POSTER_H, POSTER_W } from '../../components/PosterCard';
import { AccountButton, ThemeToggle } from '../../components/HeaderButtons';
import { EmptyState, IconButton, SectionHeader, Skeleton } from '../../components/ui';
import { favoriteList, useFavoritesStore } from '../../store/favoritesStore';
import { inProgress, useLibraryStore, type LibraryItem } from '../../store/libraryStore';
import { usePrefsStore } from '../../store/prefsStore';
import { languageName } from '../../subtitles/languages';
import { createStyles, fonts, radius, useColors } from '../../theme';
import { withAlpha } from '../../utils/color';

export default function DiscoverScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const movies = useQuery({ queryKey: ['trending', 'movie'], queryFn: () => trending('movie') });
  const tv = useQuery({ queryKey: ['trending', 'tv'], queryFn: () => trending('tv') });
  // Films and shows made in the language being learned: the audio matches the subtitles you study.
  const learning = usePrefsStore((st) => st.learningLanguage);
  const learningMode = usePrefsStore((st) => st.learningMode);
  const learnMovies = useQuery({
    queryKey: ['inLanguage', 'movie', learning],
    queryFn: () => popularInLanguage('movie', learning),
    enabled: learningMode,
  });
  const learnTv = useQuery({
    queryKey: ['inLanguage', 'tv', learning],
    queryFn: () => popularInLanguage('tv', learning),
    enabled: learningMode,
  });
  const favorites = favoriteList(useFavoritesStore((st) => st.titles));
  const learningName = languageName(learning);
  const items = useLibraryStore((s) => s.items);
  const continueList = inProgress(items);
  const hero = movies.data?.[0];
  const error = movies.error ?? tv.error;

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: 32, gap: 28 }}
      refreshControl={
        <RefreshControl
          tintColor={colors.accent}
          refreshing={movies.isRefetching || tv.isRefetching}
          onRefresh={() => {
            movies.refetch();
            tv.refetch();
            if (learningMode) {
              learnMovies.refetch();
              learnTv.refetch();
            }
          }}
        />
      }
    >
      <View style={s.header}>
        <View style={s.brand}>
          <View style={s.logo}>
            <Ionicons name="chatbox-ellipses" size={17} color={colors.accentInk} />
          </View>
          <Text style={s.brandText}>PureSubs</Text>
        </View>
        <View style={s.headerButtons}>
          <ThemeToggle />
          <IconButton icon="search" label="Search" onPress={() => router.navigate('/search')} />
          <AccountButton />
        </View>
      </View>

      {error ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Can't reach TMDB"
          body={error instanceof Error ? error.message : 'Check your connection and pull to refresh.'}
        />
      ) : (
        <>
          {hero ? <Hero item={hero} /> : <Skeleton style={s.heroBox} />}

          {continueList.length > 0 && (
            <View style={{ gap: 12 }}>
              <SectionHeader title="Continue watching" />
              <FlatList
                horizontal
                data={continueList}
                keyExtractor={(i) => i.id}
                renderItem={({ item }) => <ContinueCard item={item} />}
                contentContainerStyle={s.rail}
                showsHorizontalScrollIndicator={false}
              />
            </View>
          )}

          {favorites.length > 0 && (
            <Rail title="Favorites" data={favorites} more={{ pathname: '/browse', params: { kind: 'favorites' } }} />
          )}
          {learningMode && !learnMovies.isError && (
            <Rail
              title={`${learningName} films`}
              data={learnMovies.data}
              more={{ pathname: '/browse', params: { kind: 'language', type: 'movie', lang: learning } }}
            />
          )}
          {learningMode && !learnTv.isError && (
            <Rail
              title={`${learningName} TV`}
              data={learnTv.data}
              more={{ pathname: '/browse', params: { kind: 'language', type: 'tv', lang: learning } }}
            />
          )}
          <Rail
            title="Trending movies"
            data={movies.data?.slice(1)}
            more={{ pathname: '/browse', params: { kind: 'trending', type: 'movie' } }}
          />
          <Rail
            title="Trending TV"
            data={tv.data}
            more={{ pathname: '/browse', params: { kind: 'trending', type: 'tv' } }}
          />
        </>
      )}
    </ScrollView>
  );
}

function Hero({ item }: { item: TitleSummary }) {
  const s = useS();
  const colors = useColors();
  const uri = imageUrl(item.backdropPath, 'w1280') ?? imageUrl(item.posterPath, 'w780');
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${item.title}. Get subtitles`}
      onPress={() => openTitle(item)}
      style={s.heroBox}
    >
      {uri && <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />}
      <LinearGradient
        colors={[withAlpha(colors.bg, 0), withAlpha(colors.bg, 0.55), withAlpha(colors.bg, 0.96)]}
        locations={[0.2, 0.55, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={s.heroContent}>
        <Text style={s.heroKicker}>#1 trending this week</Text>
        <Text style={s.heroTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={s.heroMeta}>
          {[item.year, item.rating ? `★ ${item.rating.toFixed(1)}` : null].filter(Boolean).join(' · ')}
        </Text>
        <View style={s.heroCta}>
          <Ionicons name="text" size={16} color={colors.accentInk} />
          <Text style={s.heroCtaText}>Get subtitles</Text>
        </View>
      </View>
    </Pressable>
  );
}

function Rail({ title, data, more }: { title: string; data?: TitleSummary[]; more?: Href }) {
  const s = useS();
  return (
    <View style={{ gap: 12 }}>
      <SectionHeader
        title={title}
        action={
          more ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`See all ${title}`}
              onPress={() => router.push(more)}
              hitSlop={10}
            >
              <Text style={s.seeAll}>See all</Text>
            </Pressable>
          ) : undefined
        }
      />
      {data ? (
        <FlatList
          horizontal
          data={data}
          keyExtractor={(i) => `${i.type}-${i.id}`}
          renderItem={({ item }) => <PosterCard item={item} />}
          contentContainerStyle={s.rail}
          showsHorizontalScrollIndicator={false}
        />
      ) : (
        <View style={s.rail}>
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} style={{ width: POSTER_W, height: POSTER_H }} />
          ))}
        </View>
      )}
    </View>
  );
}

function ContinueCard({ item }: { item: LibraryItem }) {
  const s = useS();
  const pct = item.durationMs ? Math.min(1, item.positionMs / item.durationMs) : 0;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Resume ${item.title}`}
      onPress={() => router.push({ pathname: '/viewer/[id]', params: { id: item.id } })}
      style={s.continueCard}
    >
      <PosterArt path={item.posterPath ?? null} title={item.title} width={52} height={76} />
      <View style={{ flex: 1, gap: 6, justifyContent: 'center' }}>
        <Text style={s.continueTitle} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={s.continueMeta} numberOfLines={1}>
          {item.subtitle ?? `${Math.round(pct * 100)}% watched`}
        </Text>
        <View style={s.track}>
          <View style={[s.trackFill, { width: `${pct * 100}%` }]} />
        </View>
      </View>
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  seeAll: { color: colors.accentBright, fontFamily: fonts.bodySemi, fontSize: 14 },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: { color: colors.text, fontFamily: fonts.display, fontSize: 24, letterSpacing: -0.5 },
  heroBox: {
    marginHorizontal: 20,
    height: 320,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    justifyContent: 'flex-end',
  },
  heroContent: { padding: 20, gap: 8 },
  heroKicker: {
    alignSelf: 'flex-start',
    color: '#FFC35C', // on the dark pill over the backdrop, in both themes
    backgroundColor: 'rgba(0,0,0,0.55)',
    fontFamily: fonts.bodySemi,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  heroTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 34, lineHeight: 37, letterSpacing: -1 },
  heroMeta: { color: colors.textDim, fontFamily: fonts.body, fontSize: 13 },
  heroCta: {
    marginTop: 4,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.accent,
    paddingHorizontal: 18,
    height: 46,
    borderRadius: radius.md,
  },
  heroCtaText: { color: colors.accentInk, fontFamily: fonts.bodyBold, fontSize: 15 },
  rail: { paddingHorizontal: 20, gap: 12, flexDirection: 'row' },
  continueCard: {
    width: 240,
    flexDirection: 'row',
    gap: 12,
    padding: 10,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  continueTitle: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 14 },
  continueMeta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12 },
  track: { height: 4, borderRadius: 2, backgroundColor: colors.borderStrong },
  trackFill: { height: 4, borderRadius: 2, backgroundColor: colors.accent },
}));
