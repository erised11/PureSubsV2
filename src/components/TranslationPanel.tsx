import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { ApiError } from '../api/backend';
import { useLibraryStore, type LibraryItem } from '../store/libraryStore';
import { usePrefsStore } from '../store/prefsStore';
import { languageName } from '../subtitles/languages';
import { importTranslation } from '../subtitles/library';
import { deleteReplacedFile } from '../subtitles/storage';
import { ALIGN_VERSION, chooseMapping } from '../subtitles/trackAlign';
import { downloadTranslation, titleRefOf } from '../subtitles/translationDownload';
import type { Cue } from '../subtitles/types';
import { createStyles, fonts, radius, useColors } from '../theme';
import { LanguageSheet } from './LanguageSheet';
import { TimingButtons } from './TimingButtons';
import { TranslationStyleControls } from './TranslationStyleControls';
import { GhostButton, PrimaryButton } from './ui';

function formatShift(ms: number): string {
  const s = ms / 1000;
  return `${s >= 0 ? '+' : '−'}${Math.abs(s).toFixed(1)}s`;
}

/** Tell the user what went wrong, sending them to sign in when that's the problem. */
export function handleTranslationError(e: unknown) {
  if (e instanceof ApiError && e.code === 'sign_in_required') {
    router.push({ pathname: '/sign-in', params: { reason: 'download' } });
    return;
  }
  Alert.alert('Couldn’t get the translation', e instanceof Error ? e.message : 'Please try again.');
}

/** Bottom panel in the viewer for the translation line: show/hide, timing, look, and changing it. */
export function TranslationPanel({
  item,
  mainCues,
  translationCues,
  onClose,
}: {
  item: LibraryItem;
  mainCues: Cue[];
  translationCues: Cue[] | null;
  onClose: () => void;
}) {
  const s = useS();
  const colors = useColors();
  const sec = item.secondary;
  const setHide = useLibraryStore((st) => st.setHideSecondary);
  const nudgeSecondary = useLibraryStore((st) => st.nudgeSecondary);
  const setSecondary = useLibraryStore((st) => st.setSecondary);
  const nativeLanguage = usePrefsStore((st) => st.nativeLanguage);
  const [busy, setBusy] = useState(false);
  const [langSheet, setLangSheet] = useState(false);
  const canDownload = !!titleRefOf(item);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      handleTranslationError(e);
    } finally {
      setBusy(false);
    }
  };

  const fetchLanguage = (language: string) => {
    if (!language) return;
    if (!canDownload) {
      // Imported files and the demo: the translation has to come from Files too.
      run(() => importTranslation(item.id, language));
      return;
    }
    run(() => downloadTranslation(item, language));
  };

  const autoAlign = () => {
    if (!sec || !translationCues) return;
    const m = chooseMapping(mainCues, translationCues);
    setSecondary(item.id, { ...sec, ...m, alignVersion: ALIGN_VERSION });
    if (!m.confident) {
      Alert.alert(
        'Couldn’t line them up automatically',
        'These two files may be for different versions of the film. Adjust the timing by hand, or try another translation.',
      );
    }
  };

  const confirmRemove = () =>
    Alert.alert('Remove the translation?', 'You can add it again any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          deleteReplacedFile(item.secondary?.fileUri, undefined);
          setSecondary(item.id, null);
        },
      },
    ]);

  return (
    <View style={s.panel} testID="translation-panel">
      <View style={s.header}>
        <Text style={s.title}>{sec ? `Translation · ${languageName(sec.language) || 'Custom'}` : 'Translation'}</Text>
        <PrimaryButton label="Done" onPress={onClose} style={{ height: 38, paddingHorizontal: 16 }} />
      </View>

      {busy ? (
        <View style={s.busy}>
          <ActivityIndicator color={colors.accent} />
          <Text style={s.body}>Getting the translation…</Text>
        </View>
      ) : sec ? (
        <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 16, paddingBottom: 4 }}>
          <View style={s.row}>
            <Text style={s.label}>Show translation</Text>
            <Switch
              accessibilityLabel="Show translation"
              value={!item.hideSecondary}
              onValueChange={(v) => setHide(item.id, !v)}
              trackColor={{ true: colors.accent, false: colors.borderStrong }}
              ios_backgroundColor={colors.borderStrong}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={{ gap: 8 }}>
            <View style={s.row}>
              <Text style={s.label}>Translation timing</Text>
              <Text style={s.value}>
                {formatShift(sec.shiftMs)}
                {Math.abs(sec.scale - 1) > 1e-6 ? ' · frame rate fixed' : ''}
                {sec.steps && sec.steps.length > 1 ? ` · ${sec.steps.length - 1} cut${sec.steps.length > 2 ? 's' : ''} matched` : ''}
              </Text>
            </View>
            {!sec.confident && (
              <View style={s.warn}>
                <Ionicons name="alert-circle" size={18} color={colors.accent} />
                <Text style={s.warnText}>
                  We couldn’t match the two files’ timing automatically. If the translation runs early or late, adjust
                  it here.
                </Text>
              </View>
            )}
            <Text style={s.hint}>Compared with the main subtitle line. This doesn’t move the main subtitles.</Text>
            <TimingButtons
              compact
              choices={[
                { label: 'Translation came first', icon: 'arrow-undo-outline', direction: -1 },
                { label: 'Translation came last', icon: 'arrow-redo-outline', direction: 1 },
              ]}
              onNudge={(ms) => nudgeSecondary(item.id, ms)}
            />
            <GhostButton label="Line up automatically" icon="git-compare-outline" onPress={autoAlign} />
          </View>

          <TranslationStyleControls />

          <View style={{ gap: 8 }}>
            <GhostButton label="Change language" icon="language-outline" onPress={() => setLangSheet(true)} />
            <GhostButton
              label="Use a file from Files"
              icon="document-text-outline"
              onPress={() => run(() => importTranslation(item.id, sec.language))}
            />
            <Pressable accessibilityRole="button" onPress={confirmRemove} style={s.remove}>
              <Text style={s.removeText}>Remove translation</Text>
            </Pressable>
          </View>
        </ScrollView>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={s.body}>
            Show a second line in your own language under the subtitles, synced the same way.
          </Text>
          {nativeLanguage ? (
            <PrimaryButton
              label={`Add ${languageName(nativeLanguage)}`}
              icon="add"
              onPress={() => fetchLanguage(nativeLanguage)}
            />
          ) : null}
          <GhostButton
            label={nativeLanguage ? 'Another language' : 'Choose a language'}
            icon="language-outline"
            onPress={() => setLangSheet(true)}
          />
          {canDownload && (
            <GhostButton
              label="Use a file from Files"
              icon="document-text-outline"
              onPress={() => run(() => importTranslation(item.id, nativeLanguage))}
            />
          )}
        </View>
      )}

      <LanguageSheet
        visible={langSheet}
        title="Translation language"
        value={sec?.language ?? nativeLanguage}
        exclude={item.language}
        onSelect={fetchLanguage}
        onClose={() => setLangSheet(false)}
      />
    </View>
  );
}

const useS = createStyles((colors) => ({
  panel: {
    marginHorizontal: 10,
    marginBottom: 16,
    padding: 18,
    borderRadius: 28,
    backgroundColor: colors.sheet,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 14,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  title: { flex: 1, color: colors.text, fontFamily: fonts.display, fontSize: 18 },
  busy: { alignItems: 'center', gap: 10, paddingVertical: 20 },
  body: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  value: { color: colors.textMuted, fontFamily: fonts.bodySemi, fontSize: 13, fontVariant: ['tabular-nums'] },
  warn: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.accentTint,
  },
  warnText: { flex: 1, color: colors.textDim, fontFamily: fonts.body, fontSize: 13, lineHeight: 19 },
  hint: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
  remove: { alignItems: 'center', paddingVertical: 10 },
  removeText: { color: colors.danger, fontFamily: fonts.bodySemi, fontSize: 14 },
}));
