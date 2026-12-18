import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LanguagePairPreview } from '../../components/LanguagePairPreview';
import { LanguageSheet } from '../../components/LanguageSheet';
import { PageHeader } from '../../components/PageHeader';
import { usePrefsStore } from '../../store/prefsStore';
import { languageName } from '../../subtitles/languages';
import { createStyles, fonts, radius, useColors } from '../../theme';

/** The language being learned and the user's own language. */
export default function LanguagesScreen() {
  const s = useS();
  const insets = useSafeAreaInsets();
  const learning = usePrefsStore((st) => st.learningLanguage);
  const native = usePrefsStore((st) => st.nativeLanguage);
  const setLearning = usePrefsStore((st) => st.setLearningLanguage);
  const setNative = usePrefsStore((st) => st.setNativeLanguage);
  const learningMode = usePrefsStore((st) => st.learningMode);
  const [sheet, setSheet] = useState<'learning' | 'native' | null>(null);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <PageHeader title="Languages" />
      <ScrollView contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 32 }]}>
        <View style={s.group}>
          {learningMode && (
            <>
              <Row label="I’m learning" value={languageName(learning)} onPress={() => setSheet('learning')} />
              <View style={s.divider} />
            </>
          )}
          <Row label="I speak" value={native ? languageName(native) : 'Not set'} onPress={() => setSheet('native')} />
        </View>
        {learningMode ? (
          <Text style={s.hint}>
            Subtitles start in the film’s own language (what you hear), with a smaller translation line in the language
            you’re learning. When the film is already in the language you’re learning, the translation is in your own
            language. You can pick different languages for any title.
          </Text>
        ) : (
          <Text style={s.hint}>
            Language learning is off, so subtitles download in your own language. Turn it on in Account.
          </Text>
        )}

        {learningMode && (
          <>
            <Text style={s.section}>Example</Text>
            <LanguagePairPreview learning={learning} native={native} />
            <Text style={s.hint}>Change how the lines look in Account → Subtitle style.</Text>
          </>
        )}
      </ScrollView>

      <LanguageSheet
        visible={sheet === 'learning'}
        title="I’m learning…"
        value={learning}
        onSelect={setLearning}
        onClose={() => setSheet(null)}
      />
      <LanguageSheet
        visible={sheet === 'native'}
        title="I speak…"
        value={native}
        noneLabel="No translation"
        exclude={learningMode ? learning : undefined}
        onSelect={setNative}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

function Row({ label, value, onPress }: { label: string; value: string; onPress: () => void }) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}. Change`}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.surfaceRaised }]}
    >
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={s.rowValue}>{value}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 12 },
  group: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong, marginLeft: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 54, paddingHorizontal: 16 },
  rowLabel: { flex: 1, color: colors.textDim, fontFamily: fonts.bodyMedium, fontSize: 16 },
  rowValue: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  hint: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
  section: {
    color: colors.textMuted,
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    textTransform: 'uppercase',
    marginTop: 12,
    paddingHorizontal: 4,
  },
}));
