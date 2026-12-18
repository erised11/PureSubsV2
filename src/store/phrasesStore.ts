import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { registerScopedStore, scopedStorage } from './accountScope';
import type { Cue } from '../subtitles/types';

/** A line (or a single word from it) saved while watching, for review later. */
export interface Phrase {
  id: string;
  libraryId: string;
  /** Film or episode title, for context in the list. */
  title: string;
  /** Media time of the line, ms. */
  timeMs: number;
  /** The line in the language being learned. */
  text: string;
  /** The same line in the translation track, if there was one. */
  translation?: string;
  language: string;
  translationLanguage?: string;
  /** Set when a single word was saved rather than the whole line. */
  word?: string;
  wordTranslation?: string;
  createdAt: number;
}

export type NewPhrase = Omit<Phrase, 'id' | 'createdAt'>;

interface PhrasesStore {
  phrases: Phrase[];
  /** Saves a phrase, newest first. Saving the same line (or word) again just moves it to the top. */
  add: (p: NewPhrase) => Phrase;
  remove: (id: string) => void;
}

const sameEntry = (a: NewPhrase, b: NewPhrase) =>
  a.libraryId === b.libraryId && a.text === b.text && (a.word ?? '') === (b.word ?? '');

export const usePhrasesStore = create<PhrasesStore>()(
  persist(
    (set, get) => ({
      phrases: [],
      add: (p) => {
        const existing = get().phrases.find((x) => sameEntry(x, p));
        const phrase: Phrase = {
          ...existing,
          ...p,
          id: existing?.id ?? `p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
        };
        set((s) => ({ phrases: [phrase, ...s.phrases.filter((x) => x.id !== phrase.id)] }));
        return phrase;
      },
      remove: (id) => set((s) => ({ phrases: s.phrases.filter((x) => x.id !== id) })),
    }),
    {
      name: 'puresubs-phrases',
      storage: createJSONStorage(() => scopedStorage),
      // Loaded per account by activateAccount().
      skipHydration: true,
    },
  ),
);
registerScopedStore(usePhrasesStore);

/** Case- and accent-insensitive search over text, translation, word and title. */
export function searchPhrases(phrases: Phrase[], query: string): Phrase[] {
  const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const q = norm(query.trim());
  if (!q) return phrases;
  return phrases.filter((p) =>
    [p.text, p.translation, p.word, p.wordTranslation, p.title].some((f) => f && norm(f).includes(q)),
  );
}

function csvCell(v: string | undefined): string {
  const s = (v ?? '').replace(/\r?\n/g, ' ');
  return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV with a header row, ready for Anki ("Import file", fields: Front, Back, …). The front is the
 * word if one was saved, otherwise the whole line.
 */
export function phrasesToCsv(phrases: Phrase[]): string {
  const header = ['Front', 'Back', 'Line', 'Translation', 'Title', 'Time'];
  const rows = phrases.map((p) => {
    const front = p.word ?? p.text;
    const back = p.word ? (p.wordTranslation ?? p.translation ?? '') : (p.translation ?? '');
    const s = Math.floor(p.timeMs / 1000);
    const time = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    return [front, back, p.text, p.translation, p.title, time].map(csvCell).join(',');
  });
  return [header.join(','), ...rows].join('\n') + '\n';
}

/** Phrase data for a cue (and its paired translation) of a library item. Line breaks become spaces. */
export function phraseFromCue(
  item: {
    id: string;
    title: string;
    subtitle?: string;
    language: string;
    source?: string;
    secondary?: { language: string };
  },
  cue: Cue,
  translationCue?: Cue,
  word?: { word: string; translation?: string },
): NewPhrase {
  const flat = (t: string) => t.replace(/\s*\n\s*/g, ' ').trim();
  return {
    libraryId: item.id,
    // Episodes need their "S1 · E3" to be findable; the demo's subtitle is just a description.
    title: item.subtitle && item.source !== 'demo' ? `${item.title} · ${item.subtitle}` : item.title,
    timeMs: cue.start,
    text: flat(cue.text),
    translation: translationCue ? flat(translationCue.text) : undefined,
    language: item.language,
    translationLanguage: translationCue ? item.secondary?.language : undefined,
    word: word?.word,
    wordTranslation: word?.translation,
  };
}
