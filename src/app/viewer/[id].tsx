import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StylePanel } from '../../components/StylePanel';
import { SubtitleText } from '../../components/SubtitleText';
import { paywallAvailable, usePlusStore } from '../../billing/plusStore';
import { SyncSheet, TapSyncSheet } from '../../components/SyncSheet';
import { EmptyState, GhostButton, PrimaryButton } from '../../components/ui';
import { mediaTime, type ClockState } from '../../playback/clock';
import { usePlaybackClock } from '../../playback/usePlaybackClock';
import { useLibraryStore, type LibraryItem } from '../../store/libraryStore';
import { useStyleStore } from '../../store/styleStore';
import { activeCues } from '../../subtitles/cueIndex';
import { charsPerLineFor } from '../../subtitles/fit';
import { visibleText } from '../../subtitles/layout';
import { formatTimestamp, parseSubtitles } from '../../subtitles/parse';
import { readSubtitleFile } from '../../subtitles/storage';
import type { Cue } from '../../subtitles/types';
import { useAutoSync } from '../../sync/useAutoSync';
import { colors, fonts, radius } from '../../theme';

type Panel = 'none' | 'style' | 'sync' | 'tap';
const HIDE_CONTROLS_MS = 4000;

export default function ViewerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useLibraryStore((s) => s.items[id]);
  const [cues, setCues] = useState<Cue[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    readSubtitleFile(item.fileUri)
      .then((text) => setCues(parseSubtitles(text)))
      .catch(() => setError('The subtitle file is missing. Try downloading it again.'));
    // Only reload when the file changes, not on every progress save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.fileUri]);

  if (error || (!item && useLibraryStore.persist.hasHydrated())) {
    return (
      <View style={[s.screen, { justifyContent: 'center' }]}>
        <EmptyState
          icon="alert-circle-outline"
          title="Can’t open subtitles"
          body={error ?? 'This item is no longer in your library.'}
        >
          <GhostButton label="Close" onPress={() => router.back()} />
        </EmptyState>
      </View>
    );
  }
  if (!item || !cues) {
    return (
      <View style={[s.screen, { justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return <Viewer item={item} cues={cues} />;
}

function Viewer({ item, cues }: { item: LibraryItem; cues: Cue[] }) {
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const style = useStyleStore((st) => st.style);
  const saveProgress = useLibraryStore((st) => st.saveProgress);
  const pb = usePlaybackClock(item.positionMs, item.offsetMs);
  const [panel, setPanel] = useState<Panel>('none');
  const [controlsVisible, setControlsVisible] = useState(true);
  const [width, setWidth] = useState(360);
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const beforeSync = useRef<ClockState | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const duration = item.durationMs || cues[cues.length - 1]?.end || 1;

  // ---- what to show ----
  const time = scrubbing ?? pb.time;
  const lines = useMemo(() => {
    const active = activeCues(cues, time);
    if (active.length === 0) return { lines: [] as string[], italic: false };
    const cue: Cue =
      active.length === 1
        ? active[0]
        : {
            ...active[active.length - 1],
            start: Math.max(...active.map((c) => c.start)),
            end: Math.min(...active.map((c) => c.end)),
            text: active.map((c) => c.text).join('\n'),
          };
    // The stage has 20px padding on each side.
    const cpl = charsPerLineFor(width - 40, style);
    const v = visibleText(cue, time, { maxWords: style.maxWords, maxLines: style.maxLines, charsPerLine: cpl });
    return { lines: v.lines, italic: cue.italic };
  }, [cues, time, width, style]);

  // ---- controls auto-hide ----
  const poke = useCallback(() => {
    setControlsVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_MS);
  }, []);
  useEffect(() => {
    // Only auto-hide while playing with no panel open; paused always shows controls (see showControls).
    if (!pb.clock.playing || panel !== 'none') return;
    hideTimer.current = setTimeout(() => setControlsVisible(false), HIDE_CONTROLS_MS);
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [pb.clock.playing, panel]);
  const showControls = controlsVisible || !pb.clock.playing || panel !== 'none';

  // ---- persist progress ----
  useEffect(() => {
    const save = () => {
      const c = pb.getClock();
      const t = mediaTime(c, pb.now());
      saveProgress(item.id, Math.round(t - c.offset), c.offset);
    };
    const id = setInterval(save, 5000);
    return () => {
      clearInterval(id);
      save();
    };
    // pb.getClock/now are stable readers of a ref; re-running on every tick is unnecessary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, saveProgress]);

  // ---- sync ----
  // Read the clock directly so the value is current even mid-sync (state may be a render behind).
  const getMediaTime = useCallback(() => mediaTime(pb.getClock(), pb.now()), [pb]);
  const onSynced = useCallback((mediaAtWall: number, wall: number) => pb.resyncTo(mediaAtWall, wall), [pb]);
  const sync = useAutoSync({ cues, getMediaTime, onSynced });

  const plus = usePlusStore((st) => st.plus);
  const openSync = () => {
    // Free plans include auto-sync for downloaded titles; imported files need Plus.
    if (item.source === 'import' && !plus && paywallAvailable()) {
      router.push({ pathname: '/paywall', params: { reason: 'sync' } });
      return;
    }
    beforeSync.current = pb.getClock();
    setPanel('sync');
    sync.start();
  };
  const closePanel = () => {
    sync.cancel();
    setPanel('none');
  };
  const undoSync = () => {
    if (beforeSync.current) {
      // Restore the old relationship between wall time and media time.
      pb.setClock(beforeSync.current);
    }
    closePanel();
  };

  const nudge = (ms: number) => {
    pb.nudge(ms);
    Haptics.selectionAsync().catch(() => {});
    poke();
  };

  const justify = style.position === 'top' ? 'flex-start' : style.position === 'bottom' ? 'flex-end' : 'center';
  const offsetSec = pb.clock.offset / 1000;
  const notStarted = !pb.clock.playing && pb.time === 0 && panel === 'none';

  return (
    <View style={[s.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {showControls && (
        <View style={s.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close viewer"
            onPress={() => router.back()}
            style={s.roundBtn}
            hitSlop={6}
          >
            <Ionicons name="chevron-down" size={22} color={colors.textDim} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.topTitle} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={s.topSub} numberOfLines={1}>
              {item.subtitle ?? item.release}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Reset timing offset"
            onPress={() => pb.setOffset(0)}
            style={s.offsetPill}
          >
            <Text style={[s.offsetText, offsetSec !== 0 && { color: colors.accentBright }]}>
              {offsetSec >= 0 ? '+' : '−'}
              {Math.abs(offsetSec).toFixed(1)}s
            </Text>
          </Pressable>
        </View>
      )}

      <Pressable
        accessibilityLabel="Show controls"
        onPress={poke}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={[s.stage, { justifyContent: justify }]}
      >
        {notStarted ? (
          <View style={s.startHint}>
            <Text style={s.startTitle}>Ready when your movie is</Text>
            <Text style={s.startBody}>
              Press play at the same moment as the film, or tap “Sync to audio” once it’s running.
            </Text>
          </View>
        ) : (
          <SubtitleText lines={lines.lines} style={style} forceItalic={lines.italic} />
        )}
      </Pressable>

      {panel === 'none' && showControls && (
        <View style={s.controls}>
          <View>
            <Slider
              accessibilityLabel="Position"
              minimumValue={0}
              maximumValue={duration}
              value={pb.time}
              onSlidingStart={(v) => setScrubbing(v)}
              onValueChange={(v) => scrubbing !== null && setScrubbing(v)}
              onSlidingComplete={(v) => {
                pb.seek(v);
                setScrubbing(null);
                poke();
              }}
              minimumTrackTintColor={colors.textFaint}
              maximumTrackTintColor="#26262C"
              thumbTintColor={colors.textDim}
            />
            <View style={s.times}>
              <Text style={s.timeText}>{formatTimestamp(time)}</Text>
              <Text style={s.timeText}>{formatTimestamp(duration)}</Text>
            </View>
          </View>

          <View style={s.nudges}>
            {[-500, -100, 100, 500].map((d) => (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${d > 0 ? 'Advance' : 'Delay'} subtitles ${Math.abs(d) / 1000} seconds`}
                onPress={() => nudge(d)}
                style={({ pressed }) => [s.nudge, pressed && { backgroundColor: colors.surfaceRaised }]}
              >
                <Text style={s.nudgeText}>
                  {d > 0 ? '+' : '−'}
                  {Math.abs(d) / 1000}s
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={s.hint}>Subtitles late? Tap +. Early? Tap −.</Text>

          <View style={s.mainRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={pb.clock.playing ? 'Pause' : 'Play'}
              onPress={() => {
                pb.toggle();
                poke();
              }}
              style={s.circle}
            >
              <Ionicons name={pb.clock.playing ? 'pause' : 'play'} size={24} color={colors.textDim} />
            </Pressable>
            <PrimaryButton label="Sync to audio" icon="mic" onPress={openSync} style={{ flex: 1, height: 56 }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Subtitle style"
              onPress={() => setPanel('style')}
              style={s.circle}
            >
              <Text style={s.aa}>Aa</Text>
            </Pressable>
          </View>
        </View>
      )}

      {panel === 'sync' && (
        <SyncSheet
          phase={sync.phase}
          onCancel={closePanel}
          onDone={closePanel}
          onUndo={undoSync}
          onRetry={sync.start}
          onTapSync={() => {
            sync.cancel();
            setPanel('tap');
          }}
        />
      )}

      {panel === 'tap' && (
        <TapSyncSheet
          cues={cues}
          mediaTime={pb.time}
          onSynced={(start) => {
            pb.resyncTo(start, pb.now());
            setPanel('none');
          }}
          onClose={() => setPanel('none')}
        />
      )}

      {panel === 'style' && (
        <View style={s.styleSheet}>
          <View style={s.styleHeader}>
            <Text style={s.styleTitle}>Subtitle style</Text>
            <PrimaryButton
              label="Done"
              onPress={() => setPanel('none')}
              style={{ height: 38, paddingHorizontal: 16 }}
            />
          </View>
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 4 }}>
            <StylePanel />
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.black },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#141418',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 15 },
  topSub: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  offsetPill: {
    backgroundColor: '#141418',
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.pill,
    justifyContent: 'center',
  },
  offsetText: { color: colors.textFaint, fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
  stage: { flex: 1, paddingHorizontal: 20, paddingVertical: 24 },
  startHint: { alignItems: 'center', gap: 8, paddingHorizontal: 20 },
  startTitle: { color: colors.textDim, fontFamily: fonts.display, fontSize: 22, textAlign: 'center' },
  startBody: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  controls: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  timeText: { color: colors.textFaint, fontFamily: fonts.bodyMedium, fontSize: 12, fontVariant: ['tabular-nums'] },
  nudges: { flexDirection: 'row', gap: 8 },
  nudge: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#26262C',
    backgroundColor: '#0E0E12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeText: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  hint: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12, textAlign: 'center', marginTop: -4 },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  circle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#26262C',
    backgroundColor: '#0E0E12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aa: { color: colors.textDim, fontFamily: fonts.display, fontSize: 18 },
  styleSheet: {
    marginHorizontal: 10,
    marginBottom: 16,
    padding: 18,
    borderRadius: 28,
    backgroundColor: '#121217',
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  styleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  styleTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
});
