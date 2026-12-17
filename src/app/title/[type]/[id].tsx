import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, downloadSubtitle, hasBackend, searchSubtitles, type SubtitleFile } from '../../../api/backend';
import { imageUrl, seasonEpisodes, titleDetails, tmdbLanguage, type MediaType } from '../../../api/tmdb';
import { importAndOpen } from '../../../components/importAndOpen';
import { LanguageSheet } from '../../../components/LanguageSheet';
import { PlatformSheet } from '../../../components/PlatformSheet';
import { PosterArt } from '../../../components/PosterCard';
import {
  Chip,
  EmptyState,
  GhostButton,
  IconButton,
  PrimaryButton,
  SectionHeader,
  Skeleton,
} from '../../../components/ui';
import { paywallAvailable } from '../../../billing/plusStore';
import { useAuthStore } from '../../../store/authStore';
import { usePrefsStore } from '../../../store/prefsStore';
import { favoriteKey, useFavoritesStore } from '../../../store/favoritesStore';
import { defaultTrackLanguages, subtitleCodeForIso } from '../../../subtitles/defaults';
import { COMMON_LANGUAGE_CODES, isoLanguageName, languageName } from '../../../subtitles/languages';
import { platformName, recommendFile } from '../../../subtitles/platforms';
import { addSubtitleToLibrary, type TranslationInput } from '../../../subtitles/library';
import { pickMatchingFile } from '../../../subtitles/pickFile';
import { createStyles, fonts, radius, useColors } from '../../../theme';
import { withAlpha } from '../../../utils/color';

function formatCount(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

export default function TitleScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type: MediaType; id: string }>();
  const type: MediaType = params.type === 'tv' ? 'tv' : 'movie';
  const id = Number(params.id);

  const details = useQuery({ queryKey: ['details', type, id], queryFn: () => titleDetails(type, id) });
  // User choices; null means "use the default" (first season / episode / most-downloaded file).
  const [seasonChoice, setSeason] = useState<number | null>(null);
  const [episodeChoice, setEpisode] = useState<number | null>(null);
  // Languages default from the film's audio and the user's languages (see defaultTrackLanguages);
  // changing them here only affects this title.
  const learningLanguage = usePrefsStore((st) => st.learningLanguage);
  const nativeLanguage = usePrefsStore((st) => st.nativeLanguage);
  const recentLanguages = usePrefsStore((st) => st.recentLanguages);
  const learningMode = usePrefsStore((st) => st.learningMode);
  const platform = usePrefsStore((st) => st.platform);
  const setPlatform = usePrefsStore((st) => st.setPlatform);
  const audioIso = details.data?.originalLanguage ?? null;
  const originalCode = subtitleCodeForIso(audioIso, [learningLanguage, nativeLanguage]);
  const defaults = defaultTrackLanguages({
    audio: audioIso,
    learning: learningLanguage,
    native: nativeLanguage,
    learningMode,
  });
  const [langChoice, setLang] = useState<string | null>(null);
  const [trChoice, setTrLang] = useState<string | null>(null);
  const lang = langChoice ?? defaults.main;
  const trLangRaw = learningMode ? (trChoice ?? defaults.translation) : '';
  const trLang = trLangRaw === lang ? '' : trLangRaw;
  const [langSheet, setLangSheet] = useState<'main' | 'translation' | 'platform' | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [overviewClamped, setOverviewClamped] = useState(false);
  const isFavorite = useFavoritesStore((st) => !!st.titles[favoriteKey({ type, id })]);
  const toggleFavorite = useFavoritesStore((st) => st.toggleTitle);
  // Chip order is fixed once the film's language is known, so tapping a chip highlights it in place.
  // The original language comes first. A language picked from search that isn't a chip yet is added
  // at the end (and scrolled into view).
  const chipOrder = useMemo(
    () => [
      ...new Set(
        [
          originalCode,
          defaults.main,
          learningLanguage,
          nativeLanguage,
          ...recentLanguages,
          ...COMMON_LANGUAGE_CODES,
        ].filter(Boolean),
      ),
    ],
    // Only rebuild when the film's language arrives, not on every pick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [originalCode],
  );
  const quickLanguages = chipOrder.includes(lang) ? chipOrder : [...chipOrder, lang];
  const chipScroll = useRef<ScrollViewInstance>(null);
  const [pickedChoice, setPicked] = useState<number | null>(null);
  const [trPickedChoice, setTrPicked] = useState<number | null>(null);
  const [showTrFiles, setShowTrFiles] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const signedIn = useAuthStore((st) => st.status === 'signedIn');
  const queryClient = useQueryClient();

  const season = type === 'tv' ? (seasonChoice ?? details.data?.seasons[0]?.number ?? null) : null;

  const episodes = useQuery({
    queryKey: ['episodes', id, season],
    queryFn: () => seasonEpisodes(id, season!),
    enabled: type === 'tv' && season !== null,
  });

  const episode = type === 'tv' ? (episodeChoice ?? episodes.data?.[0]?.number ?? null) : null;

  const ready = type === 'movie' || (season !== null && episode !== null);
  const subs = useQuery({
    queryKey: ['subs', type, id, season, episode, lang],
    queryFn: () =>
      searchSubtitles({
        type,
        tmdbId: id,
        languages: [lang],
        season: season ?? undefined,
        episode: episode ?? undefined,
      }),
    // Wait for the film's details: the default language comes from its audio.
    enabled: hasBackend() && ready && !!details.data,
  });

  // Pre-select the file that matches where the user watches (its timing fits), else the most popular.
  const recommended = recommendFile(subs.data ?? [], platform);
  const fileList = useMemo(() => {
    const all = subs.data?.slice(0, 15) ?? [];
    const rec = recommended?.file;
    return rec ? [rec, ...all.filter((f) => f.fileId !== rec.fileId)] : all;
  }, [subs.data, recommended?.file]);
  const picked = subs.data?.some((f) => f.fileId === pickedChoice) ? pickedChoice : (recommended?.file.fileId ?? null);
  const pickedFile = subs.data?.find((f) => f.fileId === picked);

  const trSubs = useQuery({
    queryKey: ['subs', type, id, season, episode, trLang],
    queryFn: () =>
      searchSubtitles({
        type,
        tmdbId: id,
        languages: [trLang],
        season: season ?? undefined,
        episode: episode ?? undefined,
      }),
    enabled: hasBackend() && ready && !!trLang && !!details.data,
  });
  // The user's pick, else the file that best matches the main file's release (so timing lines up).
  const trFile =
    trSubs.data?.find((f) => f.fileId === trPickedChoice) ??
    pickMatchingFile(trSubs.data ?? [], pickedFile && { release: pickedFile.release, fps: pickedFile.fps });

  const d = details.data;
  const backdrop = imageUrl(d?.backdropPath ?? null, 'w1280');
  const episodeName = episodes.data?.find((e) => e.number === episode)?.name;
  // One library item per title/episode holds both languages.
  const libraryId = `${type}-${id}${type === 'tv' ? `-s${season}e${episode}` : ''}`;
  const libraryMeta = d && {
    id: libraryId,
    title: d.title,
    subtitle: type === 'tv' ? `S${season} · E${episode}${episodeName ? ` · ${episodeName}` : ''}` : undefined,
    tmdbId: d.id,
    type,
    season: season ?? undefined,
    episode: episode ?? undefined,
    posterPath: d.posterPath,
    backdropPath: d.backdropPath,
    language: lang,
  };

  const download = async () => {
    const file = pickedFile;
    if (!file || !libraryMeta) return;
    if (!signedIn) {
      router.push({ pathname: '/sign-in', params: { reason: 'download' } });
      return;
    }
    setDownloading(true);
    try {
      const res = await downloadSubtitle({
        fileId: file.fileId,
        type,
        tmdbId: id,
        season,
        episode,
        language: lang,
      });
      // The translation is the same title, so it doesn't use another free title. If it fails, still
      // open the main subtitles: a translation can be added from the viewer later.
      let translation: TranslationInput | undefined;
      let translationFailed = false;
      if (trLang && trFile) {
        try {
          const tr = await downloadSubtitle({
            fileId: trFile.fileId,
            type,
            tmdbId: id,
            season,
            episode,
            language: trLang,
          });
          translation = { content: tr.content, language: trLang, release: trFile.release };
        } catch {
          translationFailed = true;
        }
      }
      queryClient.invalidateQueries({ queryKey: ['me'] });
      const item = await addSubtitleToLibrary(
        res.content,
        { ...libraryMeta, release: file.release, fps: file.fps, source: 'download' },
        translation,
      );
      router.push({ pathname: '/viewer/[id]', params: { id: item.id } });
      if (translationFailed) {
        Alert.alert('Translation not downloaded', 'You can add it from the 文A button in the viewer.');
      }
      if (res.remaining !== null && res.remaining <= 0) {
        Alert.alert('That was your last free title this month', 'PureSubs Plus removes the monthly limit.');
      }
    } catch (e) {
      if (e instanceof ApiError && e.code === 'sign_in_required') {
        router.push({ pathname: '/sign-in', params: { reason: 'download' } });
      } else if (e instanceof ApiError && e.code === 'quota_exceeded') {
        if (paywallAvailable()) router.push({ pathname: '/paywall', params: { reason: 'quota' } });
        else Alert.alert('Free titles used', 'You’ve used this month’s free titles. They reset on the 1st.');
      } else {
        Alert.alert('Download failed', e instanceof Error ? e.message : 'Please try again.');
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }}>
        <View style={s.hero}>
          {backdrop && (
            <Image source={{ uri: backdrop }} style={StyleSheet.absoluteFill} contentFit="cover" transition={300} />
          )}
          <LinearGradient
            colors={[withAlpha(colors.bg, 0.1), colors.bg]}
            locations={[0.3, 1]}
            style={StyleSheet.absoluteFill}
          />
          <IconButton
            icon="chevron-back"
            label="Back"
            onPress={() => router.back()}
            style={[s.back, { top: insets.top + 8 }]}
            color="#FFFFFF"
          />
          {d && (
            <IconButton
              icon={isFavorite ? 'heart' : 'heart-outline'}
              label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              onPress={() => toggleFavorite(d)}
              style={[s.fav, { top: insets.top + 8 }]}
              color={isFavorite ? '#FF6B81' : '#FFFFFF'}
            />
          )}
          <View style={s.heroRow}>
            {d ? (
              <PosterArt path={d.posterPath} title={d.title} width={100} height={150} />
            ) : (
              <Skeleton style={{ width: 100, height: 150 }} />
            )}
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={s.title} numberOfLines={3}>
                {d?.title ?? ' '}
              </Text>
              {d && (
                <Text style={s.meta}>
                  {[
                    d.year,
                    d.runtimeMin ? `${Math.floor(d.runtimeMin / 60)}h ${d.runtimeMin % 60}m` : null,
                    d.rating ? `★ ${d.rating.toFixed(1)}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              )}
              {d?.genres.length ? <Text style={s.genres}>{d.genres.slice(0, 3).join(' · ')}</Text> : null}
              {d?.originalLanguage ? (
                <OriginalLanguage code={d.originalLanguage} matches={d.originalLanguage === tmdbLanguage(lang)} />
              ) : null}
            </View>
          </View>
        </View>

        <View style={{ gap: 20, paddingTop: 16 }}>
          {d?.overview ? (
            <View style={{ gap: 4 }}>
              {/* Measure once at full length to know whether "Read more" is needed. */}
              {!overviewClamped && !overviewOpen && (
                <Text
                  style={[s.overview, s.measure]}
                  onTextLayout={(e) => e.nativeEvent.lines.length > 4 && setOverviewClamped(true)}
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                >
                  {d.overview}
                </Text>
              )}
              <Text style={s.overview} numberOfLines={overviewOpen ? undefined : 4}>
                {d.overview}
              </Text>
              {overviewClamped && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setOverviewOpen((v) => !v)}
                  hitSlop={8}
                  style={s.readMore}
                >
                  <Text style={s.readMoreText}>{overviewOpen ? 'Show less' : 'Read more'}</Text>
                </Pressable>
              )}
            </View>
          ) : null}

          {type === 'tv' && d && (
            <View style={{ gap: 10 }}>
              <SectionHeader title="Episode" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
                {d.seasons.map((se) => (
                  <Chip
                    key={se.number}
                    label={`Season ${se.number}`}
                    selected={season === se.number}
                    onPress={() => {
                      setSeason(se.number);
                      setEpisode(null);
                    }}
                  />
                ))}
              </ScrollView>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
                {(episodes.data ?? []).map((ep) => (
                  <Chip
                    key={ep.number}
                    label={`E${ep.number}`}
                    selected={episode === ep.number}
                    onPress={() => setEpisode(ep.number)}
                  />
                ))}
              </ScrollView>
              {episodeName ? <Text style={s.epName}>{episodeName}</Text> : null}
            </View>
          )}

          <View style={{ gap: 10 }}>
            <SectionHeader title="Subtitles" />
            <ScrollView
              ref={chipScroll}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={s.chipRow}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search all languages"
                onPress={() => setLangSheet('main')}
                style={s.langSearch}
              >
                <Ionicons name="search" size={18} color={colors.text} />
              </Pressable>
              {quickLanguages.map((code) => (
                <Chip
                  key={code}
                  label={languageName(code)}
                  badge={code === originalCode ? 'Original' : undefined}
                  selected={lang === code}
                  onPress={() => setLang(code)}
                />
              ))}
            </ScrollView>
            {learningMode && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Translation: ${trLang ? languageName(trLang) : 'none'}. Change`}
                onPress={() => setLangSheet('translation')}
                style={s.trRow}
              >
                <Text style={s.trIcon}>文A</Text>
                <Text style={s.trLabel}>
                  Translation: <Text style={s.trValue}>{trLang ? languageName(trLang) : 'None'}</Text>
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
              </Pressable>
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Watching on: ${platform ? platformName(platform) : 'anywhere'}. Change`}
              onPress={() => setLangSheet('platform')}
              style={s.trRow}
            >
              <Ionicons name="tv-outline" size={16} color={colors.accentBright} />
              <Text style={s.trLabel}>
                Watching on: <Text style={s.trValue}>{platform ? platformName(platform) : 'Anywhere'}</Text>
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
            </Pressable>
            <PlatformSheet
              visible={langSheet === 'platform'}
              value={platform}
              onSelect={(id) => {
                setPlatform(id);
                setPicked(null);
              }}
              onClose={() => setLangSheet(null)}
            />
            <LanguageSheet
              visible={langSheet === 'main'}
              value={lang}
              onSelect={(code) => {
                setLang(code);
                if (!chipOrder.includes(code)) setTimeout(() => chipScroll.current?.scrollToEnd(), 50);
              }}
              onClose={() => setLangSheet(null)}
              title="Subtitle language"
              original={originalCode || undefined}
            />
            <LanguageSheet
              visible={langSheet === 'translation'}
              value={trLang}
              onSelect={(code) => {
                setTrLang(code);
                setTrPicked(null);
              }}
              onClose={() => setLangSheet(null)}
              title="Translation language"
              noneLabel="No translation"
              exclude={lang}
              original={originalCode || undefined}
            />
          </View>

          <View style={{ paddingHorizontal: 20, gap: 10 }}>
            {!hasBackend() ? (
              <EmptyState
                icon="key-outline"
                title="Subtitle downloads aren’t set up"
                body="Set EXPO_PUBLIC_API_URL in .env to the PureSubs API (see README). Meanwhile you can import a file you already have."
              >
                <GhostButton
                  label="Import .srt for this title"
                  icon="document-text-outline"
                  onPress={() => libraryMeta && importAndOpen({ ...libraryMeta, id: `${libraryId}-local` })}
                />
              </EmptyState>
            ) : subs.isLoading || !ready ? (
              [0, 1, 2].map((i) => <Skeleton key={i} style={{ height: 70, borderRadius: radius.lg }} />)
            ) : subs.isError ? (
              <EmptyState
                icon="cloud-offline-outline"
                title="Couldn’t load subtitles"
                body={subs.error instanceof Error ? subs.error.message : undefined}
              />
            ) : subs.data?.length ? (
              <>
                {fileList.map((f) => (
                  <FileRow
                    key={f.fileId}
                    file={f}
                    selected={picked === f.fileId}
                    onPress={() => setPicked(f.fileId)}
                    badge={
                      recommended?.file.fileId === f.fileId
                        ? recommended.platformMatch
                          ? `Best for ${platformName(platform)}`
                          : 'Recommended'
                        : undefined
                    }
                  />
                ))}
                {!!trLang && (
                  <View style={s.trCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={s.trCardTitle}>{languageName(trLang)} translation</Text>
                        <Text style={s.fileMeta} numberOfLines={1}>
                          {trSubs.isLoading
                            ? 'Finding a matching file…'
                            : trSubs.isError
                              ? 'Couldn’t check for translations'
                              : trFile
                                ? `${trFile.release}${trPickedChoice === null ? ' · best match' : ''}`
                                : 'None available for this title. You can add one later.'}
                        </Text>
                      </View>
                      {(trSubs.data?.length ?? 0) > 1 && (
                        <Pressable accessibilityRole="button" onPress={() => setShowTrFiles((v) => !v)} hitSlop={8}>
                          <Text style={s.trChange}>{showTrFiles ? 'Hide' : 'Change'}</Text>
                        </Pressable>
                      )}
                    </View>
                    {showTrFiles &&
                      trSubs.data
                        ?.slice(0, 10)
                        .map((f) => (
                          <FileRow
                            key={f.fileId}
                            file={f}
                            selected={trFile?.fileId === f.fileId}
                            onPress={() => setTrPicked(f.fileId)}
                          />
                        ))}
                  </View>
                )}
              </>
            ) : (
              <EmptyState
                icon="language-outline"
                title="No subtitles in this language"
                body="Try another language or import your own file."
              />
            )}
          </View>
        </View>
      </ScrollView>

      {hasBackend() && (subs.data?.length ?? 0) > 0 && (
        <LinearGradient
          colors={[withAlpha(colors.bg, 0), colors.bg]}
          locations={[0, 0.35]}
          style={[s.footer, { paddingBottom: insets.bottom + 12 }]}
        >
          <PrimaryButton
            label={signedIn ? 'Download & watch' : 'Sign in to download'}
            icon="download-outline"
            onPress={download}
            loading={downloading}
            disabled={picked === null}
          />
        </LinearGradient>
      )}
    </View>
  );
}

/** Learning works best (and auto-sync only works) when the audio is in the language you're learning. */
function OriginalLanguage({ code, matches }: { code: string; matches: boolean }) {
  const s = useS();
  const colors = useColors();
  const name = isoLanguageName(code);
  return (
    <View style={[s.origin, matches && s.originMatch]}>
      <Ionicons
        name={matches ? 'checkmark-circle' : 'volume-medium-outline'}
        size={13}
        color={matches ? colors.success : colors.textMuted}
      />
      <Text style={[s.originText, matches && { color: colors.success }]}>Audio: {name}</Text>
    </View>
  );
}

function FileRow({
  file,
  selected,
  onPress,
  badge,
}: {
  file: SubtitleFile;
  selected: boolean;
  onPress: () => void;
  badge?: string;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.file, selected && s.fileOn]}
    >
      <View style={[s.radio, selected && { borderColor: colors.accent }]}>
        {selected && <View style={s.radioDot} />}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        {badge && (
          <View style={s.recBadge}>
            <Ionicons name="sparkles" size={11} color={colors.accentBright} />
            <Text style={s.recBadgeText}>{badge}</Text>
          </View>
        )}
        <Text style={s.fileName} numberOfLines={1}>
          {file.release}
        </Text>
        <Text style={s.fileMeta}>
          {[file.trusted ? 'Trusted' : null, file.hearingImpaired ? 'SDH' : null, file.fps ? `${file.fps} fps` : null]
            .filter(Boolean)
            .join(' · ') || 'SRT'}
        </Text>
      </View>
      <View style={s.dl}>
        <Ionicons name="download-outline" size={14} color={colors.textDim} />
        <Text style={s.fileMeta}>{formatCount(file.downloads)}</Text>
      </View>
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  hero: { height: 330, justifyContent: 'flex-end', backgroundColor: colors.surface },
  back: { position: 'absolute', left: 16, backgroundColor: 'rgba(0,0,0,0.5)' },
  fav: { position: 'absolute', right: 16, backgroundColor: 'rgba(0,0,0,0.5)' },
  measure: { position: 'absolute', opacity: 0, left: 0, right: 0 },
  readMore: { alignSelf: 'flex-start', paddingHorizontal: 20 },
  readMoreText: { color: colors.accentBright, fontFamily: fonts.bodySemi, fontSize: 14 },
  recBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  recBadgeText: {
    color: colors.accentBright,
    fontFamily: fonts.bodyBold,
    fontSize: 11,
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 16, paddingHorizontal: 20 },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 28, lineHeight: 31, letterSpacing: -0.6 },
  meta: { color: colors.textDim, fontFamily: fonts.body, fontSize: 13 },
  genres: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12 },
  overview: { color: colors.textDim, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, paddingHorizontal: 20 },
  chipRow: { paddingHorizontal: 20, gap: 8, alignItems: 'center' },
  langSearch: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  origin: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
  },
  originMatch: { backgroundColor: withAlpha(colors.success, 0.14) },
  originText: { color: colors.textMuted, fontFamily: fonts.bodySemi, fontSize: 11 },
  trRow: {
    marginHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  trIcon: { color: colors.accentBright, fontFamily: fonts.bodyBold, fontSize: 14 },
  trLabel: { flex: 1, color: colors.textMuted, fontFamily: fonts.body, fontSize: 14 },
  trValue: { color: colors.text, fontFamily: fonts.bodySemi },
  trCard: {
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
  },
  trCardTitle: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  trChange: { color: colors.accent, fontFamily: fonts.bodySemi, fontSize: 14 },
  epName: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 13, paddingHorizontal: 20 },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fileOn: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: colors.textFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  fileName: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 14 },
  fileMeta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12 },
  dl: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 24 },
}));
