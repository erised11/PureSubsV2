import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { createStyles, fonts, radius, useColors } from '../theme';
import type { IconName } from './ui';

export interface TimingChoice {
  /** What the user noticed, in their words: "Heard the audio first". */
  label: string;
  icon: IconName;
  /** +1 or −1: which way this moves the timing. */
  direction: 1 | -1;
}

const STEPS = [100, 500, 2000];

/**
 * Two buttons that describe what the user noticed ("heard it first" / "saw it first") instead of
 * asking them to work out plus or minus. Each tap moves the timing by the chosen step.
 */
export function TimingButtons({
  choices,
  onNudge,
  compact = false,
  title,
  hint,
}: {
  choices: [TimingChoice, TimingChoice];
  onNudge: (deltaMs: number) => void;
  compact?: boolean;
  /** Heading above the buttons, e.g. "Adjust sync". */
  title?: string;
  /** Short explanation next to the heading. */
  hint?: string;
}) {
  const s = useS();
  const colors = useColors();
  const [step, setStep] = useState(500);
  const press = (dir: 1 | -1) => {
    onNudge(dir * step);
    Haptics.selectionAsync().catch(() => {});
  };
  return (
    <View style={{ gap: 8 }}>
      {title && (
        <View style={s.header}>
          <Ionicons name="swap-horizontal" size={14} color={colors.textMuted} />
          <Text style={s.title} accessibilityRole="header">
            {title}
          </Text>
          {hint && <Text style={s.hint}>{hint}</Text>}
        </View>
      )}
      <View style={s.row}>
        {choices.map((c) => (
          <Pressable
            key={c.label}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            accessibilityHint={`Moves the timing by ${step / 1000} seconds`}
            onPress={() => press(c.direction)}
            style={({ pressed }) => [s.button, compact && s.buttonCompact, pressed && s.pressed]}
          >
            <Ionicons name={c.icon} size={18} color={colors.accent} />
            <Text style={s.label} numberOfLines={2}>
              {c.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={s.steps}>
        <Text style={s.stepsLabel}>Each tap</Text>
        {STEPS.map((ms) => (
          <Pressable
            key={ms}
            accessibilityRole="radio"
            accessibilityState={{ selected: step === ms }}
            accessibilityLabel={`Each tap moves ${ms / 1000} seconds`}
            onPress={() => setStep(ms)}
            hitSlop={6}
            style={[s.step, step === ms && s.stepOn]}
          >
            <Text style={[s.stepText, step === ms && { color: colors.text }]}>{ms / 1000}s</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const useS = createStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: {
    color: colors.textMuted,
    fontFamily: fonts.bodyBold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  hint: { flex: 1, textAlign: 'right', color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  row: { flexDirection: 'row', gap: 8 },
  button: {
    flex: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  buttonCompact: { minHeight: 48 },
  pressed: { backgroundColor: colors.surfaceRaised },
  label: { flexShrink: 1, color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 18 },
  steps: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  stepsLabel: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12, marginRight: 2 },
  step: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  stepOn: { backgroundColor: colors.surfaceRaised },
  stepText: { color: colors.textFaint, fontFamily: fonts.bodySemi, fontSize: 12, fontVariant: ['tabular-nums'] },
}));
