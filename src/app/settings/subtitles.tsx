import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LanguagePairPreview } from '../../components/LanguagePairPreview';
import { PageHeader } from '../../components/PageHeader';
import { StylePanel } from '../../components/StylePanel';
import { StylePreview } from '../../components/SubtitleText';
import { TranslationStyleControls } from '../../components/TranslationStyleControls';
import { usePrefsStore } from '../../store/prefsStore';
import { useStyleStore } from '../../store/styleStore';
import { createStyles, fonts, radius } from '../../theme';

/** How subtitles look: the main line, then the translation line. */
export default function SubtitleStyleScreen() {
  const s = useS();
  const insets = useSafeAreaInsets();
  const style = useStyleStore((st) => st.style);
  const learning = usePrefsStore((st) => st.learningLanguage);
  const native = usePrefsStore((st) => st.nativeLanguage);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <PageHeader title="Subtitle style" />
      <ScrollView
        contentContainerStyle={[s.body, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={s.card}>
          <Text style={s.cardTitle}>Subtitles</Text>
          <StylePreview style={style} />
          <StylePanel />
        </View>

        <View style={s.card}>
          <Text style={s.cardTitle}>Translation line</Text>
          <Text style={s.body2}>The smaller line in your own language. It uses the same font as the subtitles.</Text>
          <LanguagePairPreview learning={learning} native={native} />
          <TranslationStyleControls showColor />
        </View>
      </ScrollView>
    </View>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 20 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 18, gap: 14 },
  cardTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
  body2: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
}));
