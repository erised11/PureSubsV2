import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import type { LibraryItem } from '../store/libraryStore';
import { phraseFromCue, usePhrasesStore } from '../store/phrasesStore';
import { usePrefsStore } from '../store/prefsStore';
import { languageName } from '../subtitles/languages';
import type { Cue } from '../subtitles/types';
import { getTranslator } from '../translate/translator';
import { createStyles, fonts, radius, useColors } from '../theme';
import { Sheet } from './Sheet';
import { GhostButton, PrimaryButton } from './ui';

type Lookup =
  { state: 'loading' | 'unavailable' } | { state: 'done'; text: string } | { state: 'error'; message: string };

const flat = (t: string) => t.replace(/\s*\n\s*/g, ' ');

interface Props {
  /** Null = closed. */
  word: string | null;
  item: LibraryItem;
  cue: Cue | null;
  translationCue?: Cue;
  onClose: () => void;
}

/** A tapped word: its translation (when the build can translate), the line it's from, and saving. */
export function WordSheet({ word, onClose, ...rest }: Props) {
  return (
    <Sheet visible={!!word} title="Word" onClose={onClose}>
      {/* Keyed by word so "saved" flags start fresh for each word. */}
      {word && <WordBody key={word} word={word} {...rest} />}
    </Sheet>
  );
}

function WordBody({ word, item, cue, translationCue }: Omit<Props, 'onClose' | 'word'> & { word: string }) {
  const s = useS();
  const colors = useColors();
  const nativeLanguage = usePrefsStore((st) => st.nativeLanguage);
  const target = item.secondary?.language || nativeLanguage;
  const add = usePhrasesStore((st) => st.add);
  const [result, setResult] = useState<Lookup | null>(null);
  const [savedWord, setSavedWord] = useState(false);
  const [savedLine, setSavedLine] = useState(false);
  const translator = getTranslator();
  const canTranslate = translator.isAvailable() && !!target && !!item.language;
  const lookup: Lookup = !canTranslate ? { state: 'unavailable' } : (result ?? { state: 'loading' });

  useEffect(() => {
    if (!canTranslate) return;
    let cancelled = false;
    getTranslator()
      .translate(word, item.language, target)
      .then((text) => !cancelled && setResult({ state: 'done', text }))
      .catch(
        (e: unknown) => !cancelled && setResult({ state: 'error', message: e instanceof Error ? e.message : 'Failed' }),
      );
    return () => {
      cancelled = true;
    };
  }, [canTranslate, word, item.language, target]);

  const save = (whole: boolean) => {
    if (!cue) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    if (whole) {
      add(phraseFromCue(item, cue, translationCue));
      setSavedLine(true);
    } else {
      const translation = lookup.state === 'done' ? lookup.text : undefined;
      add(phraseFromCue(item, cue, translationCue, { word, translation }));
      setSavedWord(true);
    }
  };

  return (
    <View style={s.body}>
      <Text style={s.word} selectable>
        {word}
      </Text>

      <View style={s.card}>
        {lookup.state === 'loading' && <ActivityIndicator color={colors.accent} />}
        {lookup.state === 'done' && (
          <>
            <Text style={s.cardLabel}>{languageName(target)}</Text>
            <Text style={s.translated} selectable>
              {lookup.text}
            </Text>
          </>
        )}
        {lookup.state === 'error' && <Text style={s.note}>Couldn’t translate this word: {lookup.message}</Text>}
        {lookup.state === 'unavailable' && (
          <Text style={s.note}>
            {!target
              ? 'Set your own language in Account → Languages to see word translations.'
              : 'Word translation runs on your iPhone and needs the full PureSubs app. You can still save the word and its line.'}
          </Text>
        )}
        {translator.lookUp && (
          <GhostButton label="Look up in Dictionary" icon="book-outline" onPress={() => translator.lookUp?.(word)} />
        )}
      </View>

      {cue && (
        <View style={{ gap: 6 }}>
          <Text style={s.cardLabel}>From the line</Text>
          <Text style={s.line}>{flat(cue.text)}</Text>
          {translationCue && <Text style={s.lineTr}>{flat(translationCue.text)}</Text>}
        </View>
      )}

      <View style={{ gap: 10, marginTop: 'auto' }}>
        <PrimaryButton
          label={savedWord ? 'Word saved' : 'Save word'}
          icon={savedWord ? 'checkmark' : 'bookmark-outline'}
          onPress={() => save(false)}
          disabled={savedWord || !cue}
        />
        <GhostButton
          label={savedLine ? 'Line saved' : 'Save the whole line'}
          icon={savedLine ? 'checkmark' : 'chatbox-ellipses-outline'}
          onPress={() => !savedLine && save(true)}
        />
        <View style={s.tip}>
          <Ionicons name="information-circle-outline" size={16} color={colors.textFaint} />
          <Text style={s.tipText}>Saved words and lines are in Library → Phrases.</Text>
        </View>
      </View>
    </View>
  );
}

const useS = createStyles((colors) => ({
  body: { flex: 1, paddingHorizontal: 20, paddingBottom: 40, gap: 20 },
  word: { color: colors.text, fontFamily: fonts.display, fontSize: 34 },
  card: {
    gap: 10,
    padding: 16,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLabel: { color: colors.textFaint, fontFamily: fonts.bodySemi, fontSize: 12, textTransform: 'uppercase' },
  translated: { color: colors.accentBright, fontFamily: fonts.bodySemi, fontSize: 22 },
  note: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  line: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 17, lineHeight: 24 },
  lineTr: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center' },
  tipText: { color: colors.textFaint, fontFamily: fonts.body, fontSize: 12 },
}));
