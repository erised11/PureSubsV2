import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DualSubtitle } from '../components/DualSubtitle';
import { LanguageSheet } from '../components/LanguageSheet';
import { GhostButton, PrimaryButton, type IconName } from '../components/ui';
import { usePrefsStore } from '../store/prefsStore';
import { DEFAULT_STYLE, DEFAULT_TRANSLATION_STYLE } from '../store/styleStore';
import { addSubtitleToLibrary } from '../subtitles/library';
import { demoFor, sampleLines } from '../subtitles/demo';
import { COMMON_LANGUAGE_CODES, deviceLanguage, languageName, LANGUAGES } from '../subtitles/languages';
import { createStyles, fonts, radius, useColors } from '../theme';

type Step = 'purpose' | 'native' | 'learning' | 'ready';
type Mode = 'learning' | 'subtitles';

/**
 * First launch: subtitles only or language learning, "I speak…", "I'm learning…" (learning only),
 * then a quick look at how the subtitles will appear.
 */
export default function OnboardingScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const prefs = usePrefsStore();
  const [step, setStep] = useState<Step>('purpose');
  const [mode, setMode] = useState<Mode>(() => (prefs.learningMode ? 'learning' : 'subtitles'));
  const learningOn = mode === 'learning';
  const steps: Step[] = learningOn ? ['purpose', 'native', 'learning', 'ready'] : ['purpose', 'native', 'ready'];
  const next = () => setStep(steps[Math.min(steps.indexOf(step) + 1, steps.length - 1)]);
  const back = () => setStep(steps[Math.max(steps.indexOf(step) - 1, 0)]);
  const [native, setNative] = useState(() => prefs.nativeLanguage || deviceLanguage() || 'en');
  const [learning, setLearning] = useState(() =>
    prefs.learningLanguage && prefs.learningLanguage !== native
      ? prefs.learningLanguage
      : native === 'es'
        ? 'en'
        : 'es',
  );
  const [sheet, setSheet] = useState(false);

  const finish = (openDemo: boolean) => {
    prefs.setLearningMode(learningOn);
    if (learningOn) prefs.setLearningLanguage(learning);
    prefs.setNativeLanguage(native);
    prefs.completeOnboarding();
    router.back();
    if (openDemo) {
      // Subtitles only: a single track in their own language.
      const demo = learningOn ? demoFor(learning, native) : demoFor(native, '');
      addSubtitleToLibrary(demo.srt, demo.meta, demo.translation)
        .then((item) => router.push({ pathname: '/viewer/[id]', params: { id: item.id } }))
        .catch(() => {});
    }
  };
  // Skipping isn't answering: the questions come back next launch.
  const skip = () => router.back();

  const picking = step === 'native' ? native : learning;
  const setPicking = (code: string) => {
    if (step === 'native') {
      setNative(code);
      if (code === learning) setLearning(code === 'es' ? 'en' : 'es');
    } else {
      setLearning(code);
    }
  };
  // Common languages, with the current pick always visible even if it's not a common one.
  // Fixed order so a tap highlights in place. Languages picked from "More languages" are added at the end.
  const quick = [...new Set([...COMMON_LANGUAGE_CODES, native, learning])].filter(
    (c) => !!c && (step === 'native' || c !== native),
  );
  const sample = learningOn ? sampleLines(learning, native) : sampleLines(native, '');

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <View style={s.top}>
        <View style={s.dots}>
          {steps.map((st) => (
            <View key={st} style={[s.dot, st === step && s.dotOn]} />
          ))}
        </View>
        <Pressable accessibilityRole="button" onPress={skip} hitSlop={10}>
          <Text style={s.skip}>Skip</Text>
        </Pressable>
      </View>

      {step === 'ready' ? (
        <View style={s.body}>
          <Text style={s.kicker}>PureSubs</Text>
          {learningOn ? (
            <>
              <Text style={s.h1}>Learn {languageName(learning)} with anything you watch</Text>
              <Text style={s.lead}>
                Your phone shows the {languageName(learning)} subtitles with {languageName(native)} underneath, in sync
                with the film on your TV or in the cinema.
              </Text>
            </>
          ) : (
            <>
              <Text style={s.h1}>Subtitles for anything you watch</Text>
              <Text style={s.lead}>
                Your phone shows {languageName(native)} subtitles in sync with the film on your TV or in the cinema.
              </Text>
            </>
          )}
          <View style={s.preview}>
            <DualSubtitle
              main={{ lines: [sample.main], italic: false, cue: null }}
              translation={sample.translation ? { lines: [sample.translation], italic: false, cue: null } : null}
              style={{ ...DEFAULT_STYLE, size: 24 }}
              translationStyle={DEFAULT_TRANSLATION_STYLE}
              hidden={false}
              revealed={false}
              onReveal={() => {}}
            />
          </View>
          {learningOn ? (
            <View style={s.features}>
              <Feature icon="eye-off-outline" text="Hide the translation to test yourself; tap to peek." />
              <Feature icon="bookmark-outline" text="Hold a line or tap a word to save it to Phrases." />
              <Feature icon="time-outline" text="Missed a line? Recent lines has the last 30." />
            </View>
          ) : (
            <View style={s.features}>
              <Feature icon="ear-outline" text="Auto-sync listens to the film and lines the subtitles up." />
              <Feature icon="text-outline" text="Pick the font, size and colours that suit the room." />
              <Feature icon="time-outline" text="Missed a line? Recent lines has the last 30." />
              <Text style={s.hint}>You can turn on language learning any time in Account.</Text>
            </View>
          )}
          <View style={{ gap: 10, marginTop: 'auto' }}>
            <PrimaryButton label="Try the demo" icon="play" onPress={() => finish(true)} />
            <GhostButton label="Start exploring" onPress={() => finish(false)} />
          </View>
        </View>
      ) : step === 'purpose' ? (
        <View style={s.body}>
          <Text style={s.h1}>How will you use PureSubs?</Text>
          <Text style={s.lead}>You can change this any time in Account.</Text>
          <View style={{ gap: 12, paddingVertical: 8 }}>
            <ModeOption
              icon="film-outline"
              title="Just subtitles"
              body="Subtitles in your own language, in sync with the film or show you’re watching."
              selected={!learningOn}
              onPress={() => setMode('subtitles')}
            />
            <ModeOption
              icon="school-outline"
              title="Subtitles and language learning"
              body="The film’s language with a translation underneath, plus tap-a-word, saved phrases and films picked for your language."
              selected={learningOn}
              onPress={() => setMode('learning')}
            />
          </View>
          <View style={{ marginTop: 'auto' }}>
            <PrimaryButton label="Continue" onPress={next} />
          </View>
        </View>
      ) : (
        <View style={s.body}>
          <Text style={s.h1}>{step === 'native' ? 'I speak…' : 'I’m learning…'}</Text>
          <Text style={s.lead}>
            {step === 'learning'
              ? 'The language of the films you’ll watch. It shows on top, and auto-sync listens for it.'
              : learningOn
                ? 'Your own language, for the translation line.'
                : 'The language you want your subtitles in.'}
          </Text>
          <ScrollView contentContainerStyle={s.grid} style={{ flexGrow: 0 }}>
            {quick.map((code) => {
              const selected = code === picking;
              const lang = LANGUAGES.find((l) => l.code === code);
              return (
                <Pressable
                  key={code}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setPicking(code)}
                  style={[s.option, selected && s.optionOn]}
                >
                  <Text style={[s.optionName, selected && { color: colors.text }]}>{languageName(code)}</Text>
                  {lang && lang.native !== lang.name && <Text style={s.optionNative}>{lang.native}</Text>}
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="button" onPress={() => setSheet(true)} style={[s.option, s.more]}>
              <Ionicons name="search" size={16} color={colors.textMuted} />
              <Text style={s.optionName}>More languages</Text>
            </Pressable>
          </ScrollView>
          <View style={{ marginTop: 'auto', gap: 10 }}>
            <PrimaryButton label="Continue" onPress={next} disabled={!picking} />
            <GhostButton label="Back" onPress={back} />
          </View>
        </View>
      )}

      <LanguageSheet
        visible={sheet}
        value={picking}
        title={step === 'native' ? 'I speak…' : 'I’m learning…'}
        exclude={step === 'learning' ? native : undefined}
        onSelect={setPicking}
        onClose={() => setSheet(false)}
      />
    </View>
  );
}

function ModeOption(p: { icon: IconName; title: string; body: string; selected: boolean; onPress: () => void }) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: p.selected }}
      accessibilityLabel={p.title}
      onPress={p.onPress}
      style={[s.mode, p.selected && s.optionOn]}
    >
      <Ionicons name={p.icon} size={24} color={p.selected ? colors.accent : colors.textMuted} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[s.modeTitle, p.selected && { color: colors.text }]}>{p.title}</Text>
        <Text style={s.modeBody}>{p.body}</Text>
      </View>
      <Ionicons
        name={p.selected ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={p.selected ? colors.accent : colors.borderStrong}
      />
    </Pressable>
  );
}

function Feature({ icon, text }: { icon: IconName; text: string }) {
  const s = useS();
  const colors = useColors();
  return (
    <View style={s.feature}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      <Text style={s.featureText}>{text}</Text>
    </View>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 20 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', height: 44 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.borderStrong },
  dotOn: { width: 22, backgroundColor: colors.accent },
  skip: { color: colors.textMuted, fontFamily: fonts.bodySemi, fontSize: 15 },
  body: { flex: 1, gap: 14, paddingTop: 12 },
  kicker: { color: colors.accent, fontFamily: fonts.bodyBold, fontSize: 13, textTransform: 'uppercase' },
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 32, lineHeight: 36, letterSpacing: -0.8 },
  lead: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 8 },
  option: {
    minWidth: '47%',
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  optionOn: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  optionName: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 15 },
  optionNative: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 8, borderStyle: 'dashed' },
  mode: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeTitle: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 16 },
  modeBody: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  hint: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  preview: {
    backgroundColor: colors.black,
    borderRadius: radius.xl,
    paddingVertical: 28,
    paddingHorizontal: 16,
    marginVertical: 6,
  },
  features: { gap: 12 },
  feature: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  featureText: { flex: 1, color: colors.textDim, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
}));
