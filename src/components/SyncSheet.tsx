import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, Switch, Text, View } from 'react-native';
import { lastStartedIndex } from '../subtitles/cueIndex';
import type { Cue } from '../subtitles/types';
import type { SyncPhase } from '../sync/useAutoSync';
import { createStyles, fonts, radius, useColors } from '../theme';
import { withAlpha } from '../utils/color';
import { GhostButton, PrimaryButton } from './ui';

function formatJump(ms: number): string {
  const sign = ms >= 0 ? '+' : '−';
  const s = Math.abs(ms) / 1000;
  if (s >= 60) return `${sign}${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
  return `${sign}${s.toFixed(1)}s`;
}

function Pulse() {
  const s = useS();
  const colors = useColors();
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={s.pulseWrap}>
      <Animated.View
        style={[
          s.pulseRing,
          {
            opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.8, 0] }),
            transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.6] }) }],
          },
        ]}
      />
      <View style={s.pulseCore}>
        <Ionicons name="mic" size={32} color={colors.accentInk} />
      </View>
    </View>
  );
}

export function SyncSheet({
  phase,
  onCancel,
  onDone,
  onUndo,
  onRetry,
  onTapSync,
  keepInSync = false,
  onKeepInSync,
}: {
  phase: SyncPhase;
  /** "Keep in sync": listen again every so often and correct drift. */
  keepInSync?: boolean;
  onKeepInSync?: (on: boolean) => void;
  onCancel: () => void;
  onDone: () => void;
  onUndo: () => void;
  onRetry: () => void;
  onTapSync: () => void;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <View style={s.sheet} testID="sync-sheet">
      {(phase.kind === 'listening' || phase.kind === 'preparing' || phase.kind === 'matching') && (
        <>
          {phase.kind === 'matching' ? <ActivityIndicator size="large" color={colors.accent} /> : <Pulse />}
          <Text style={s.title}>
            {phase.kind === 'preparing'
              ? phase.progress > 0
                ? `Getting ready… ${Math.round(phase.progress * 100)}%`
                : 'Getting ready…'
              : phase.kind === 'listening'
                ? 'Listening…'
                : 'Matching dialogue…'}
          </Text>
          <Text style={s.body}>
            Hold your phone toward the speaker.{'\n'}Everything is processed on your phone; no audio is uploaded.
          </Text>
          <GhostButton label="Cancel" onPress={onCancel} />
        </>
      )}

      {phase.kind === 'success' && (
        <>
          <View style={[s.badge, { backgroundColor: withAlpha(colors.success, 0.16) }]}>
            <Ionicons name="checkmark" size={36} color={colors.success} />
          </View>
          <Text style={s.title}>Synced · jumped {formatJump(phase.jumpMs)}</Text>
          <Text style={s.body}>
            Matched {phase.result.cueIndices.length} line{phase.result.cueIndices.length === 1 ? '' : 's'} · confidence{' '}
            {Math.round(phase.result.confidence * 100)}%
          </Text>
          {onKeepInSync && (
            <View style={s.keepRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.keepTitle}>Keep in sync</Text>
                <Text style={s.keepBody}>Listens for a few seconds every 1½ minutes and fixes any drift.</Text>
              </View>
              <Switch
                accessibilityLabel="Keep in sync"
                value={keepInSync}
                onValueChange={onKeepInSync}
                trackColor={{ true: colors.accent, false: colors.borderStrong }}
                ios_backgroundColor={colors.borderStrong}
                thumbColor="#FFFFFF"
              />
            </View>
          )}
          <View style={s.row}>
            <GhostButton label="Undo" onPress={onUndo} style={{ flex: 1 }} />
            <PrimaryButton label="Done" onPress={onDone} style={{ flex: 1, height: 48 }} />
          </View>
        </>
      )}

      {(phase.kind === 'failed' || phase.kind === 'unavailable') && (
        <>
          <View style={[s.badge, { backgroundColor: colors.accentTint }]}>
            <Ionicons
              name={phase.kind === 'failed' ? 'ear-outline' : 'construct-outline'}
              size={32}
              color={colors.accent}
            />
          </View>
          <Text style={s.title}>{phase.kind === 'failed' ? "Couldn't sync" : 'Auto-sync needs the full app'}</Text>
          <Text style={s.body}>
            {phase.kind === 'failed'
              ? phase.reason
              : 'Listening to audio uses on-device speech recognition, which Expo Go can’t load. Install the TestFlight build, or use tap-to-sync.'}
          </Text>
          <View style={s.row}>
            {phase.kind === 'failed' ? (
              <GhostButton label="Try again" icon="refresh" onPress={onRetry} style={{ flex: 1 }} />
            ) : (
              <GhostButton label="Close" onPress={onCancel} style={{ flex: 1 }} />
            )}
            <PrimaryButton label="Tap-to-sync" icon="hand-left" onPress={onTapSync} style={{ flex: 1, height: 48 }} />
          </View>
        </>
      )}
    </View>
  );
}

/** Pick lines with enough words to recognise when heard. */
function isRecognisable(c: Cue) {
  return c.text.split(/\s+/).length >= 3;
}

/**
 * Manual sync: show an upcoming line; the user taps when they hear it and we jump there.
 */
export function TapSyncSheet({
  cues,
  mediaTime,
  onSynced,
  onClose,
}: {
  cues: Cue[];
  mediaTime: number;
  onSynced: (cueStartMs: number) => void;
  onClose: () => void;
}) {
  const s = useS();
  const colors = useColors();
  const [idx, setIdx] = useState(() => {
    let i = Math.max(0, lastStartedIndex(cues, mediaTime) + 1);
    while (i < cues.length - 1 && !isRecognisable(cues[i])) i++;
    return Math.min(i, cues.length - 1);
  });
  const cue = cues[idx];
  const step = (dir: 1 | -1) => {
    let i = idx + dir;
    while (i > 0 && i < cues.length - 1 && !isRecognisable(cues[i])) i += dir;
    setIdx(Math.max(0, Math.min(cues.length - 1, i)));
  };
  if (!cue) return null;

  return (
    <View style={s.sheet} testID="tap-sync-sheet">
      <Text style={s.kicker}>Tap when you hear this line</Text>
      <Text style={s.quote} numberOfLines={4}>
        “{cue.text.replace(/\n/g, ' ')}”
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="I hear it now"
        onPress={() => onSynced(cue.start)}
        style={({ pressed }) => [s.tapTarget, pressed && { transform: [{ scale: 0.98 }], opacity: 0.9 }]}
      >
        <Ionicons name="hand-left" size={22} color={colors.accentInk} />
        <Text style={s.tapLabel}>Now!</Text>
      </Pressable>
      <View style={s.row}>
        <GhostButton label="Earlier line" icon="chevron-back" onPress={() => step(-1)} style={{ flex: 1 }} />
        <GhostButton label="Later line" icon="chevron-forward" onPress={() => step(1)} style={{ flex: 1 }} />
      </View>
      <Pressable accessibilityRole="button" onPress={onClose} hitSlop={8}>
        <Text style={s.link}>Cancel</Text>
      </Pressable>
    </View>
  );
}

const useS = createStyles((colors) => ({
  sheet: {
    marginHorizontal: 10,
    marginBottom: 24,
    padding: 22,
    borderRadius: 28,
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    gap: 14,
  },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 21, textAlign: 'center' },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  keepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    alignSelf: 'stretch',
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
  },
  keepTitle: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 15 },
  keepBody: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  badge: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  pulseWrap: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  pulseRing: { position: 'absolute', width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accent },
  pulseCore: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: {
    color: colors.accentBright,
    fontFamily: fonts.bodySemi,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  quote: { color: colors.text, fontFamily: fonts.bodyMedium, fontSize: 20, lineHeight: 28, textAlign: 'center' },
  tapTarget: {
    alignSelf: 'stretch',
    height: 72,
    borderRadius: radius.xl,
    backgroundColor: colors.accent,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapLabel: { color: colors.accentInk, fontFamily: fonts.display, fontSize: 22 },
  link: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 14 },
}));
