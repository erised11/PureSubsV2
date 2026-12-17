import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, downloadSubtitle, hasBackend, searchSubtitles, type SubtitleFile } from '../../../api/backend';
import { imageUrl, seasonEpisodes, titleDetails, type MediaType } from '../../../api/tmdb';
import { importAndOpen } from '../../../components/importAndOpen';
import { LanguageSheet } from '../../../components/LanguageSheet';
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
import { COMMON_LANGUAGE_CODES, languageName } from '../../../subtitles/languages';
import { addSubtitleToLibrary } from '../../../subtitles/library';
import { colors, fonts, radius } from '../../../theme';

function formatCount(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

export default function TitleScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ type: MediaType; id: string }>();
  const type: MediaType = params.type === 'tv' ? 'tv' : 'movie';
  const id = Number(params.id);

  const details = useQuery({ queryKey: ['details', type, id], queryFn: () => titleDetails(type, id) });
  // User choices; null means "use the default" (first season / episode / most-downloaded file).
  const [seasonChoice, setSeason] = useState<number | null>(null);
  const [episodeChoice, setEpisode] = useState<number | null>(null);
  const lang = usePrefsStore((st) => st.language);
  const setLang = usePrefsStore((st) => st.setLanguage);
  const recentLanguages = usePrefsStore((st) => st.recentLanguages);
  const [langSheet, setLangSheet] = useState(false);
  // Selected first, then recent picks, then the common set.
  const quickLanguages = [...new Set([lang, ...recentLanguages, ...COMMON_LANGUAGE_CODES])];
  const [pickedChoice, setPicked] = useState<number | null>(null);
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
    enabled: hasBackend() && ready,
  });

  const picked = subs.data?.some((f) => f.fileId === pickedChoice) ? pickedChoice : (subs.data?.[0]?.fileId ?? null);

  const d = details.data;
  const backdrop = imageUrl(d?.backdropPath ?? null, 'w1280');
  const episodeName = episodes.data?.find((e) => e.number === episode)?.name;
  const libraryId = `${type}-${id}${type === 'tv' ? `-s${season}e${episode}` : ''}-${lang}`;
  const libraryMeta = d && {
    id: libraryId,
    title: d.title,
    subtitle: type === 'tv' ? `S${season} · E${episode}${episodeName ? ` · ${episodeName}` : ''}` : undefined,
    tmdbId: d.id,
    type,
    posterPath: d.posterPath,
    backdropPath: d.backdropPath,
    language: lang,
  };

  const download = async () => {
    const file = subs.data?.find((f) => f.fileId === picked);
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
      queryClient.invalidateQueries({ queryKey: ['me'] });
      const item = await addSubtitleToLibrary(res.content, {
        ...libraryMeta,
        release: file.release,
        source: 'download',
      });
      router.push({ pathname: '/viewer/[id]', params: { id: item.id } });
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
            colors={['rgba(11,11,15,0.1)', colors.bg]}
            locations={[0.3, 1]}
            style={StyleSheet.absoluteFill}
          />
          <IconButton
            icon="chevron-back"
            label="Back"
            onPress={() => router.back()}
            style={[s.back, { top: insets.top + 8 }]}
          />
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
            </View>
          </View>
        </View>

        <View style={{ gap: 20, paddingTop: 16 }}>
          {d?.overview ? (
            <Text style={s.overview} numberOfLines={4}>
              {d.overview}
            </Text>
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
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Search all languages"
                onPress={() => setLangSheet(true)}
                style={s.langSearch}
              >
                <Ionicons name="search" size={18} color={colors.text} />
              </Pressable>
              {quickLanguages.map((code) => (
                <Chip key={code} label={languageName(code)} selected={lang === code} onPress={() => setLang(code)} />
              ))}
            </ScrollView>
            <LanguageSheet visible={langSheet} value={lang} onSelect={setLang} onClose={() => setLangSheet(false)} />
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
              subs.data
                .slice(0, 15)
                .map((f) => (
                  <FileRow key={f.fileId} file={f} selected={picked === f.fileId} onPress={() => setPicked(f.fileId)} />
                ))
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
          colors={['rgba(11,11,15,0)', colors.bg]}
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

function FileRow({ file, selected, onPress }: { file: SubtitleFile; selected: boolean; onPress: () => void }) {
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

const s = StyleSheet.create({
  hero: { height: 330, justifyContent: 'flex-end', backgroundColor: colors.surface },
  back: { position: 'absolute', left: 16, backgroundColor: 'rgba(0,0,0,0.5)' },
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
  fileOn: { backgroundColor: '#1E1910', borderColor: colors.accent },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#55524C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent },
  fileName: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 14 },
  fileMeta: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 12 },
  dl: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 24 },
});
