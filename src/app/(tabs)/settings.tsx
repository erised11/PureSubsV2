import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountCard } from '../../components/AccountCard';
import { StylePanel } from '../../components/StylePanel';
import { StylePreview } from '../../components/SubtitleText';
import { useStyleStore } from '../../store/styleStore';
import { colors, fonts, radius } from '../../theme';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const style = useStyleStore((s) => s.style);

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 40, gap: 24 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={s.h1} accessibilityRole="header">
        Settings
      </Text>

      <View style={s.card}>
        <Text style={s.cardTitle}>Subtitle style</Text>
        <StylePreview style={style} />
        <StylePanel />
      </View>

      <AccountCard />

      <View style={s.card}>
        <Text style={s.cardTitle}>About auto-sync</Text>
        <Text style={s.body}>
          Auto-sync listens for about 12 seconds, transcribes the dialogue on your phone, and finds where those words
          appear in the subtitles. No audio leaves your device. It needs the PureSubs development build, not Expo Go.
        </Text>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  h1: { color: colors.text, fontFamily: fonts.display, fontSize: 32, letterSpacing: -0.8 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 18, gap: 14 },
  cardTitle: { color: colors.text, fontFamily: fonts.display, fontSize: 18 },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21 },
});
