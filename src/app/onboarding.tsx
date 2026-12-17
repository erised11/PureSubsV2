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

type Step = 'native' | 'learning' | 'ready';

/** First launch: "I speak…", "I'm learning…", then a quick look at dual subtitles. */
export default function OnboardingScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const prefs = usePrefsStore();
  const [step, setStep] = useState<Step>('native');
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
    prefs.setLearningLanguage(learning);
    prefs.setNativeLanguage(native);
    prefs.completeOnboarding();
    router.back();
    if (openDemo) {
      const demo = demoFor(learning, native);
      addSubtitleToLibrary(demo.srt, demo.meta, demo.translation)
        .then((item) => router.push({ pathname: '/viewer/[id]', params: { id: item.id } }))
        .catch(() => {});
    }
  };
  const skip = () => {
    prefs.completeOnboarding();
    router.back();
  };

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
  const sample = sampleLines(learning, native);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }]}>
      <View style={s.top}>
        <View style={s.dots}>
          {(['native', 'learning', 'ready'] as Step[]).map((st) => (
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
          <Text style={s.h1}>Learn {languageName(learning)} with anything you watch</Text>
          <Text style={s.lead}>
            Your phone shows the {languageName(learning)} subtitles with {languageName(native)} underneath, in sync with
            the film on your TV or in the cinema.
          </Text>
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
          <View style={s.features}>
            <Feature icon="eye-off-outline" text="Hide the translation to test yourself; tap to peek." />
            <Feature icon="bookmark-outline" text="Hold a line or tap a word to save it to Phrases." />
            <Feature icon="time-outline" text="Missed a line? Recent lines has the last 30." />
          </View>
          <View style={{ gap: 10, marginTop: 'auto' }}>
            <PrimaryButton label="Try the demo" icon="play" onPress={() => finish(true)} />
            <GhostButton label="Start exploring" onPress={() => finish(false)} />
          </View>
        </View>
      ) : (
        <View style={s.body}>
          <Text style={s.h1}>{step === 'native' ? 'I speak…' : 'I’m learning…'}</Text>
          <Text style={s.lead}>
            {step === 'native'
              ? 'Your own language, for the translation line.'
              : 'The language of the films you’ll watch. It shows on top, and auto-sync listens for it.'}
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
            <PrimaryButton
              label="Continue"
              onPress={() => setStep(step === 'native' ? 'learning' : 'ready')}
              disabled={!picking}
            />
            {step === 'learning' && <GhostButton label="Back" onPress={() => setStep('native')} />}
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
