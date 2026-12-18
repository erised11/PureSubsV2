import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccountCard } from '../components/AccountCard';
import { PageHeader } from '../components/PageHeader';
import { PlatformSheet } from '../components/PlatformSheet';
import { Chip, type IconName } from '../components/ui';
import { usePrefsStore } from '../store/prefsStore';
import { activePreset, useStyleStore } from '../store/styleStore';
import { languageName } from '../subtitles/languages';
import { platformName } from '../subtitles/platforms';
import { createStyles, fonts, radius, useColors } from '../theme';

/** Account and settings, opened from the button at the top right of the main screens. */
export default function AccountScreen() {
  const s = useS();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const prefs = usePrefsStore();
  const style = useStyleStore((st) => st.style);
  const presets = useStyleStore((st) => st.presets);
  const preset = activePreset(style, presets);
  const [platformOpen, setPlatformOpen] = useState(false);

  return (
    <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
      <PageHeader title="Account" />
      <ScrollView
        contentContainerStyle={{ paddingTop: 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 40, gap: 24 }}
      >
        <AccountCard />

        <Group title="Watching">
          <Row icon="tv-outline" label="Where I watch" onPress={() => setPlatformOpen(true)}>
            <Text style={s.rowValue} numberOfLines={1}>
              {prefs.platform ? platformName(prefs.platform) : 'Anywhere'}
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </Row>
          <View style={s.divider} />
          <Row icon="school-outline" label="Language learning">
            <View style={{ flex: 1 }} />
            <Switch
              accessibilityLabel="Language learning"
              value={prefs.learningMode}
              onValueChange={prefs.setLearningMode}
              trackColor={{ true: colors.accent, false: colors.borderStrong }}
              ios_backgroundColor={colors.borderStrong}
              thumbColor="#FFFFFF"
            />
          </Row>
        </Group>
        <Text style={s.note}>
          {prefs.learningMode
            ? 'Two lines (the film’s language and a translation), tap-a-word, saved phrases and films picked for your language.'
            : 'Plain subtitles in your own language: one line, no learning extras.'}
        </Text>

        <Group title="Settings">
          <LinkRow
            icon="language-outline"
            label="Languages"
            value={
              prefs.learningMode
                ? `${languageName(prefs.learningLanguage)}${prefs.nativeLanguage ? ` · ${languageName(prefs.nativeLanguage)}` : ''}`
                : prefs.nativeLanguage
                  ? languageName(prefs.nativeLanguage)
                  : 'Not set'
            }
            href="/settings/languages"
          />
          <View style={s.divider} />
          <LinkRow
            icon="text-outline"
            label="Subtitle style"
            value={preset?.name ?? 'Custom'}
            href="/settings/subtitles"
          />
          <View style={s.divider} />
          <Row icon="contrast-outline" label="Appearance">
            <View style={s.segment}>
              <Chip label="Dark" selected={prefs.appearance === 'dark'} onPress={() => prefs.setAppearance('dark')} />
              <Chip
                label="Light"
                selected={prefs.appearance === 'light'}
                onPress={() => prefs.setAppearance('light')}
              />
            </View>
          </Row>
        </Group>

        <View style={{ gap: 8 }}>
          <Text style={s.section}>About auto-sync</Text>
          <Text style={s.body}>
            Auto-sync listens for about 12 seconds, transcribes the dialogue on your phone, and finds where those words
            appear in the subtitles. The translation follows automatically. No audio leaves your device.
          </Text>
        </View>
      </ScrollView>

      <PlatformSheet
        visible={platformOpen}
        value={prefs.platform}
        onSelect={prefs.setPlatform}
        onClose={() => setPlatformOpen(false)}
      />
    </View>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  const s = useS();
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.section}>{title}</Text>
      <View style={s.group}>{children}</View>
    </View>
  );
}

function Row({
  icon,
  label,
  onPress,
  children,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
  children: ReactNode;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [s.row, pressed && onPress && { backgroundColor: colors.surfaceRaised }]}
    >
      <View style={s.icon}>
        <Ionicons name={icon} size={18} color={colors.accentBright} />
      </View>
      <Text style={s.rowLabel}>{label}</Text>
      {children}
    </Pressable>
  );
}

function LinkRow({ icon, label, value, href }: { icon: IconName; label: string; value: string; href: Href }) {
  const s = useS();
  const colors = useColors();
  return (
    <Row icon={icon} label={`${label}`} onPress={() => router.push(href)}>
      <Text style={s.rowValue} numberOfLines={1}>
        {value}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
    </Row>
  );
}

const useS = createStyles((colors) => ({
  screen: { flex: 1, backgroundColor: colors.bg },
  section: {
    color: colors.textMuted,
    fontFamily: fonts.bodySemi,
    fontSize: 13,
    textTransform: 'uppercase',
    paddingHorizontal: 4,
  },
  group: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong, marginLeft: 60 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16 },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
  rowValue: { flex: 1, textAlign: 'right', color: colors.textMuted, fontFamily: fonts.body, fontSize: 14 },
  segment: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end', gap: 6 },
  note: {
    color: colors.textMuted,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    marginTop: -16,
    paddingHorizontal: 4,
  },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21, paddingHorizontal: 4 },
}));
