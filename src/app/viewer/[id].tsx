import Ionicons from '@expo/vector-icons/Ionicons';
import Slider from '@react-native-community/slider';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { paywallAvailable, usePlusStore } from '../../billing/plusStore';
import { DualSubtitle } from '../../components/DualSubtitle';
import { HistorySheet } from '../../components/HistorySheet';
import { LockButton } from '../../components/LockButton';
import { QuickStyleBar } from '../../components/QuickStyleBar';
import { StylePanel } from '../../components/StylePanel';
import { SyncSheet, TapSyncSheet } from '../../components/SyncSheet';
import { TimingButtons } from '../../components/TimingButtons';
import { TranslationPanel } from '../../components/TranslationPanel';
import { usePinchToResize } from '../../components/usePinchToResize';
import { EmptyState, GhostButton, PrimaryButton, type IconName } from '../../components/ui';
import { WordSheet } from '../../components/WordSheet';
import { mediaTime, type ClockState } from '../../playback/clock';
import { usePlaybackClock } from '../../playback/usePlaybackClock';
import { useLibraryStore, type LibraryItem } from '../../store/libraryStore';
import { phraseFromCue, usePhrasesStore } from '../../store/phrasesStore';
import { usePrefsStore } from '../../store/prefsStore';
import { translationLineStyle, useStyleStore } from '../../store/styleStore';
import { displayAt, translationDisplay } from '../../subtitles/display';
import { formatTimestamp, parseSubtitles } from '../../subtitles/parse';
import { readSubtitleFile } from '../../subtitles/storage';
import { ALIGN_VERSION, chooseMapping, IDENTITY_MAPPING, pairedCue } from '../../subtitles/trackAlign';
import type { Cue } from '../../subtitles/types';
import { useAutoSync } from '../../sync/useAutoSync';
import { useKeepInSync } from '../../sync/useKeepInSync';
import { preloadWhisper, useWhisperTranscriber } from '../../sync/useWhisperTranscriber';
import { createStyles, darkColors, fonts, lightColors, radius, ThemeContext, useColors } from '../../theme';
import { isLightColor } from '../../utils/color';

type Panel = 'none' | 'style' | 'sync' | 'tap' | 'translation';

/**
 * The viewer ignores the app's light/dark setting: its controls follow the subtitle screen colour
 * (black by default, so it doesn't light up a dark room).
 */
export default function ViewerScreen() {
  const screenColor = useStyleStore((st) => st.style.screenColor);
  const palette = isLightColor(screenColor) ? lightColors : darkColors;
  return (
    <ThemeContext.Provider value={palette}>
      <StatusBar style={palette.scheme === 'light' ? 'dark' : 'light'} />
      <ViewerLoader />
    </ThemeContext.Provider>
  );
}

function ViewerLoader() {
  const s = useS();
  const colors = useColors();
  const screenColor = useStyleStore((st) => st.style.screenColor);
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = useLibraryStore((st) => st.items[id]);
  const [cues, setCues] = useState<Cue[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedTranslation, setLoadedTranslation] = useState<{ uri: string; cues: Cue[] } | null>(null);

  useEffect(() => {
    if (!item) return;
    readSubtitleFile(item.fileUri)
      .then((text) => setCues(parseSubtitles(text)))
      .catch(() => setError('The subtitle file is missing. Try downloading it again.'));
    // Only reload when the file changes, not on every progress save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.fileUri]);

  const translationUri = item?.secondary?.fileUri;
  useEffect(() => {
    if (!translationUri) return;
    let cancelled = false;
    readSubtitleFile(translationUri)
      .then((text) => !cancelled && setLoadedTranslation({ uri: translationUri, cues: parseSubtitles(text) }))
      // A missing translation file shouldn't block watching: just show the main line.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [translationUri]);
  // Only use cues loaded from the current file (the translation may have just been changed or removed).
  const translationCues = translationUri && loadedTranslation?.uri === translationUri ? loadedTranslation.cues : null;

  if (error || (!item && useLibraryStore.persist.hasHydrated())) {
    return (
      <View style={[s.screen, { backgroundColor: screenColor, justifyContent: 'center' }]}>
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
      <View style={[s.screen, { backgroundColor: screenColor, justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return <Viewer item={item} cues={cues} translationCues={translationCues} />;
}

function Viewer({ item, cues, translationCues }: { item: LibraryItem; cues: Cue[]; translationCues: Cue[] | null }) {
  const s = useS();
  const colors = useColors();
  useKeepAwake();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const landscape = win.width > win.height;
  const style = useStyleStore((st) => st.style);
  const translationStyle = useStyleStore((st) => st.translation);
  const learningMode = usePrefsStore((st) => st.learningMode);
  const addPhrase = usePhrasesStore((st) => st.add);
  const saveProgress = useLibraryStore((st) => st.saveProgress);
  const pb = usePlaybackClock(item.positionMs, item.offsetMs);
  const [panel, setPanel] = useState<Panel>('none');
  /** The style panel starts with the quick controls; "More" opens the full editor. */
  const [styleMore, setStyleMore] = useState(false);
  const updateStyle = useStyleStore((st) => st.update);
  const keepInSync = usePrefsStore((st) => st.keepInSync);
  const setKeepInSync = usePrefsStore((st) => st.setKeepInSync);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [width, setWidth] = useState(360);
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  /** The tapped word and the line it came from (captured at tap time; the line moves on). */
  const [wordTap, setWordTap] = useState<{ word: string; cue: Cue | null; translation?: Cue } | null>(null);
  /** Start of the cue whose translation was revealed while translations are hidden. */
  const [revealedAt, setRevealedAt] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; icon: IconName } | null>(null);
  /** Locked: touching the screen does nothing (no controls, word taps or saving) until unlocked. */
  const [locked, setLocked] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const beforeSync = useRef<ClockState | null>(null);
  const duration = item.durationMs || cues[cues.length - 1]?.end || 1;

  // ---- what to show ----
  const time = scrubbing ?? pb.time;
  const mapping = item.secondary ?? IDENTITY_MAPPING;
  // Plain-subtitles mode shows one track: no translation line, word look-ups or saved phrases.
  const shownTranslationCues = learningMode ? translationCues : null;
  const stageWidth = width - 40; // the stage has 20px padding on each side
  const main = useMemo(() => displayAt(cues, time, style, stageWidth), [cues, time, stageWidth, style]);
  const trStyle = useMemo(() => translationLineStyle(style, translationStyle), [style, translationStyle]);
  const translation = useMemo(
    () =>
      shownTranslationCues ? translationDisplay(main, shownTranslationCues, time, mapping, trStyle, stageWidth) : null,
    // mapping's fields, not the object: it's rebuilt each render for items without a translation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shownTranslationCues, main, time, mapping.scale, mapping.shiftMs, mapping.steps, trStyle, stageWidth],
  );
  const pairFor = useCallback(
    (cue: Cue | null) => (cue && translationCues ? pairedCue(cue, translationCues, mapping) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [translationCues, mapping.scale, mapping.shiftMs, mapping.steps],
  );

  // Translations aligned by an older version (one offset for the whole film) drift after any cut
  // where the two releases differ. Work them out again once; keep the old timing if unsure.
  const setSecondary = useLibraryStore((st) => st.setSecondary);
  useEffect(() => {
    const sec = item.secondary;
    if (!sec || !translationCues || (sec.alignVersion ?? 1) >= ALIGN_VERSION) return;
    const m = chooseMapping(cues, translationCues);
    setSecondary(item.id, m.confident || !sec.confident ? { ...sec, ...m, alignVersion: ALIGN_VERSION } : { ...sec, alignVersion: ALIGN_VERSION });
  }, [item.id, item.secondary, cues, translationCues, setSecondary]);

  const showToast = (text: string, icon: IconName = 'bookmark') => {
    setToast({ text, icon });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 1800);
  };
  useEffect(() => () => void (toastTimer.current && clearTimeout(toastTimer.current)), []);

  const saveCurrentLine = () => {
    if (!main.cue) return;
    addPhrase(phraseFromCue(item, main.cue, pairFor(main.cue)));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast('Saved to Phrases');
  };

  const onWordPress = (word: string) => {
    setWordTap({ word, cue: main.cue, translation: pairFor(main.cue) });
    Haptics.selectionAsync().catch(() => {});
  };

  // ---- controls: they stay until "Full screen" (or a tap on the subtitles) hides them; a tap brings them back ----
  const poke = useCallback(() => setControlsVisible(true), []);
  const hideControls = () => setControlsVisible(false);
  const showControls = !locked && (controlsVisible || panel !== 'none');

  const lockScreen = () => {
    setLocked(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    showToast('Screen locked · hold the lock to unlock', 'lock-closed');
  };
  const unlockScreen = () => {
    setLocked(false);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // Bring the controls straight back: that's why people unlock, and it moves the lock out from
    // under their finger.
    poke();
  };
  const onStagePress = () => {
    if (locked) showToast('Screen locked · hold the lock to unlock', 'lock-closed');
    else if (panel !== 'none') return;
    else setControlsVisible((v) => !v);
  };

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
  const transcriber = useWhisperTranscriber(item.language);
  const sync = useAutoSync({ cues, getMediaTime, onSynced, transcriber });
  // Get speech recognition ready while the user finds their place, so tapping sync starts listening
  // straight away. Only if the model is already downloaded; after the opening animation.
  useEffect(() => {
    const t = setTimeout(preloadWhisper, 1500);
    return () => clearTimeout(t);
  }, []);
  useKeepInSync({
    enabled: keepInSync,
    // Not while a manual sync is using the microphone, and only while the film is running.
    playing: pb.clock.playing && panel !== 'sync' && panel !== 'tap',
    cues,
    transcriber,
    getMediaTime,
    onSynced,
    onAdjusted: (ms) => showToast(`Re-synced ${ms >= 0 ? '+' : '−'}${(Math.abs(ms) / 1000).toFixed(1)}s`, 'mic'),
  });

  // ---- pinch to resize ----
  const pinch = usePinchToResize({
    enabled: !locked,
    getSize: () => useStyleStore.getState().style.size,
    onSize: (size) => updateStyle({ size }),
    onEnd: (size) => showToast(`Text size ${size}`, 'text'),
  });
  const openStyle = () => {
    setStyleMore(false);
    setPanel('style');
  };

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

  // Positive = subtitles move earlier (they were lagging the audio). TimingButtons gives the haptic.
  const nudge = (ms: number) => {
    pb.nudge(ms);
    poke();
  };
  const togglePlay = () => {
    pb.toggle();
    poke();
  };

  const justify = style.position === 'top' ? 'flex-start' : style.position === 'bottom' ? 'flex-end' : 'center';
  const offsetSec = pb.clock.offset / 1000;
  const notStarted = !pb.clock.playing && pb.time === 0 && panel === 'none' && !locked;
  const hasTranslation = learningMode && !!item.secondary;

  // In landscape an open panel sits beside the subtitles instead of covering them.
  const sidePanel = landscape && panel !== 'none';
  const topBarVisible = showControls && !sidePanel;

  const slider = (
    <Slider
      accessibilityLabel="Position"
      style={landscape ? { flex: 1 } : undefined}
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
      maximumTrackTintColor={colors.borderStrong}
      thumbTintColor={colors.textDim}
    />
  );
  const playButton = (size: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={pb.clock.playing ? 'Pause' : 'Play'}
      onPress={togglePlay}
      style={[s.circle, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Ionicons name={pb.clock.playing ? 'pause' : 'play'} size={size * 0.43} color={colors.textDim} />
    </Pressable>
  );
  const styleButton = (size: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Subtitle style"
      onPress={openStyle}
      style={[s.circle, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Text style={s.aa}>Aa</Text>
    </Pressable>
  );
  const timing = (
    <TimingButtons
      title={landscape ? undefined : 'Adjust sync'}
      hint={landscape ? undefined : 'Tap whichever came first'}
      compact={landscape}
      choices={[
        { label: 'Heard the audio first', icon: 'ear-outline', direction: 1 },
        { label: 'Saw the subtitle first', icon: 'eye-outline', direction: -1 },
      ]}
      onNudge={nudge}
    />
  );

  const portraitControls = (
    <View style={s.controls}>
      <View>
        {slider}
        <View style={s.times}>
          <Text style={s.timeText}>{formatTimestamp(time)}</Text>
          <Text style={s.timeText}>{formatTimestamp(duration)}</Text>
        </View>
      </View>
      {timing}
      <View style={s.mainRow}>
        {playButton(56)}
        <PrimaryButton label="Sync to audio" icon="mic" onPress={openSync} style={{ flex: 1, height: 56 }} />
        {styleButton(56)}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Full screen"
        accessibilityHint="Hides the controls. Tap the screen to bring them back."
        onPress={hideControls}
        style={({ pressed }) => [s.fullscreen, pressed && { backgroundColor: colors.surfaceRaised }]}
      >
        <Ionicons name="expand-outline" size={16} color={colors.textDim} />
        <Text style={s.fullscreenText}>Full screen</Text>
        <Text style={s.fullscreenHint}>· tap the screen to bring controls back</Text>
      </Pressable>
    </View>
  );

  // Landscape: one compact block so the subtitles keep most of the (short) screen.
  const landscapeControls = (
    <View style={[s.controls, s.controlsLand]}>
      <View style={s.landRow}>
        <Text style={s.timeText}>{formatTimestamp(time)}</Text>
        {slider}
        <Text style={s.timeText}>{formatTimestamp(duration)}</Text>
      </View>
      <View style={s.landRow}>
        {playButton(48)}
        <View style={{ flex: 1 }}>{timing}</View>
        <PrimaryButton label="Sync" icon="mic" onPress={openSync} style={{ height: 48, paddingHorizontal: 16 }} />
        {styleButton(48)}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Full screen"
          accessibilityHint="Hides the controls. Tap the screen to bring them back."
          onPress={hideControls}
          hitSlop={8}
          style={({ pressed }) => [s.circle, s.fullscreenLand, pressed && { backgroundColor: colors.surfaceRaised }]}
        >
          <Ionicons name="expand-outline" size={20} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );

  let panelNode: ReactNode = null;
  if (panel === 'sync') {
    panelNode = (
      <SyncSheet
        phase={sync.phase}
        onCancel={closePanel}
        onDone={closePanel}
        onUndo={undoSync}
        onRetry={sync.start}
        keepInSync={keepInSync}
        onKeepInSync={setKeepInSync}
        onTapSync={() => {
          sync.cancel();
          setPanel('tap');
        }}
      />
    );
  } else if (panel === 'tap') {
    panelNode = (
      <TapSyncSheet
        cues={cues}
        mediaTime={pb.time}
        onSynced={(start) => {
          pb.resyncTo(start, pb.now());
          setPanel('none');
        }}
        onClose={() => setPanel('none')}
      />
    );
  } else if (panel === 'translation') {
    panelNode = (
      <TranslationPanel
        item={item}
        mainCues={cues}
        translationCues={translationCues}
        onClose={() => setPanel('none')}
      />
    );
  } else if (panel === 'style') {
    panelNode = (
      <View style={[s.styleSheet, sidePanel && s.styleSheetSide]}>
        <View style={s.styleHeader}>
          {styleMore ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setStyleMore(false)}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ionicons name="chevron-back" size={18} color={colors.text} />
              <Text style={s.styleTitle}>All style options</Text>
            </Pressable>
          ) : (
            <Text style={s.styleTitle}>Subtitle style</Text>
          )}
          <PrimaryButton label="Done" onPress={() => setPanel('none')} style={{ height: 38, paddingHorizontal: 16 }} />
        </View>
        {!styleMore ? (
          <QuickStyleBar showTranslation={hasTranslation && !item.hideSecondary} onMore={() => setStyleMore(true)} />
        ) : sidePanel ? (
          <StylePanel />
        ) : (
          <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ paddingBottom: 4 }}>
            <StylePanel />
          </ScrollView>
        )}
      </View>
    );
  }

  return (
    <View
      style={[
        s.screen,
        {
          backgroundColor: style.screenColor,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
          flexDirection: sidePanel ? 'row' : 'column',
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        {topBarVisible && (
          <View style={[s.topBar, landscape && { paddingTop: 4 }]}>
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
              {keepInSync && <Ionicons name="mic" size={11} color={colors.accentBright} />}
              <Text style={[s.offsetText, offsetSec !== 0 && { color: colors.accentBright }]}>
                {offsetSec >= 0 ? '+' : '−'}
                {Math.abs(offsetSec).toFixed(1)}s
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recent lines"
              onPress={() => setHistoryOpen(true)}
              style={s.roundBtn}
              hitSlop={4}
            >
              <Ionicons name="time-outline" size={20} color={colors.textDim} />
            </Pressable>
            {learningMode && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={item.secondary ? 'Translation settings' : 'Add a translation'}
                onPress={() => setPanel(panel === 'translation' ? 'none' : 'translation')}
                style={[s.roundBtn, hasTranslation && !item.hideSecondary && s.roundBtnOn]}
                hitSlop={4}
              >
                <Text style={[s.trIcon, hasTranslation && !item.hideSecondary && { color: colors.accentBright }]}>
                  文A
                </Text>
                {item.secondary && !item.secondary.confident && <View style={s.dot} />}
              </Pressable>
            )}
          </View>
        )}

        <View style={{ flex: 1 }} {...pinch}>
        <Pressable
          accessibilityLabel={locked ? 'Screen locked' : showControls ? 'Hide controls' : 'Show controls'}
          accessibilityHint={locked || !learningMode ? undefined : 'Press and hold to save the current line'}
          onPress={onStagePress}
          onLongPress={locked || !learningMode ? undefined : saveCurrentLine}
          delayLongPress={450}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={[s.stage, landscape && { paddingVertical: 8 }, { justifyContent: justify }]}
        >
          {notStarted ? (
            <View style={s.startHint}>
              <Text style={s.startTitle}>Ready when your movie is</Text>
              <Text style={s.startBody}>
                Press play at the same moment as the film, or tap “Sync to audio” once it’s running.
              </Text>
            </View>
          ) : (
            <DualSubtitle
              main={main}
              translation={translation}
              style={style}
              translationStyle={translationStyle}
              hidden={!!item.hideSecondary}
              revealed={revealedAt !== null && revealedAt === main.cue?.start}
              onReveal={() => !locked && setRevealedAt(main.cue?.start ?? null)}
              language={item.language}
              onWordPress={locked || !learningMode ? undefined : onWordPress}
            />
          )}
          {toast && (
            <View style={s.toast} pointerEvents="none" accessibilityLiveRegion="polite">
              <Ionicons name={toast.icon} size={14} color={colors.accentInk} />
              <Text style={s.toastText}>{toast.text}</Text>
            </View>
          )}
        </Pressable>
        </View>

        {panel === 'none' && showControls && (landscape ? landscapeControls : portraitControls)}
        {!sidePanel && panelNode}
      </View>

      {sidePanel && (
        <ScrollView
          style={[s.side, { width: Math.min(440, win.width * 0.46) }]}
          contentContainerStyle={{ paddingVertical: 8 }}
        >
          {panelNode}
        </ScrollView>
      )}

      {!showControls && !locked && panel === 'none' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Subtitle style"
          onPress={openStyle}
          hitSlop={12}
          style={[s.fsStyleBtn, { bottom: insets.bottom + 16 }]}
        >
          <Text style={s.aa}>Aa</Text>
        </Pressable>
      )}
      {!showControls && panel === 'none' && (
        <LockButton
          locked={locked}
          onLock={lockScreen}
          onUnlock={unlockScreen}
          onLockedTap={() => showToast('Hold the lock to unlock', 'lock-closed')}
          bottom={insets.bottom + 16}
        />
      )}

      <HistorySheet
        visible={historyOpen}
        onClose={() => setHistoryOpen(false)}
        item={item}
        cues={cues}
        translationCues={shownTranslationCues}
        mapping={mapping}
        time={time}
      />
      <WordSheet
        word={wordTap?.word ?? null}
        item={item}
        cue={wordTap?.cue ?? null}
        translationCue={wordTap?.translation}
        onClose={() => setWordTap(null)}
      />
    </View>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8 },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundBtnOn: { backgroundColor: colors.accentTint },
  trIcon: { color: colors.textDim, fontFamily: fonts.bodyBold, fontSize: 14 },
  dot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  toast: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
  },
  toastText: { color: colors.accentInk, fontFamily: fonts.bodyBold, fontSize: 13 },
  topTitle: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 15 },
  topSub: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  offsetPill: {
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  offsetText: { color: colors.textFaint, fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
  stage: { flex: 1, paddingHorizontal: 20, paddingVertical: 24 },
  startHint: { alignItems: 'center', gap: 8, paddingHorizontal: 20 },
  startTitle: { color: colors.textDim, fontFamily: fonts.display, fontSize: 22, textAlign: 'center' },
  startBody: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  controls: { paddingHorizontal: 20, paddingBottom: 12, gap: 12 },
  controlsLand: { gap: 6, paddingBottom: 6 },
  landRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -4 },
  timeText: { color: colors.textFaint, fontFamily: fonts.bodyMedium, fontSize: 12, fontVariant: ['tabular-nums'] },
  mainRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fullscreen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: radius.pill,
  },
  fullscreenLand: { width: 48, height: 48, borderRadius: 24, borderColor: colors.textFaint },
  fullscreenText: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  fullscreenHint: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  circle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aa: { color: colors.textDim, fontFamily: fonts.display, fontSize: 18 },
  // Mirrors the lock button on the other side; low-key for a dark room.
  fsStyleBtn: {
    position: 'absolute',
    left: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    opacity: 0.85,
  },
  side: { flexGrow: 0, borderLeftWidth: 1, borderLeftColor: colors.border },
  styleSheet: {
    marginHorizontal: 10,
    marginBottom: 16,
    padding: 18,
    borderRadius: 28,
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  styleSheetSide: { marginBottom: 8 },
  styleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  styleTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
}));
