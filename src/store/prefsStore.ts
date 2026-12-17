import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export interface Prefs {
  /** The language being learned (OpenSubtitles code). Usually the film's audio; shown large on top. */
  learningLanguage: string;
  /** The viewer's own language, shown as the translation line. '' = no translation. */
  nativeLanguage: string;
  /** Recently chosen languages, most recent first; shown as quick chips. */
  recentLanguages: string[];
  /** Whether first-launch onboarding has been completed or skipped. */
  onboarded: boolean;
  /** Language-learning features (translation line, phrases, word taps, learning rails). Off = plain subtitles. */
  learningMode: boolean;
  /** App colors outside the viewer. */
  appearance: 'dark' | 'light';
  /** Where the user usually watches (a STREAMING_PLATFORMS id), used to recommend a subtitle file. '' = not set. */
  platform: string;
  /** Auto-sync keeps listening every so often while watching and corrects drift. */
  keepInSync: boolean;
}

interface PrefsStore extends Prefs {
  setLearningLanguage: (code: string) => void;
  setNativeLanguage: (code: string) => void;
  completeOnboarding: () => void;
  setLearningMode: (on: boolean) => void;
  setAppearance: (appearance: 'dark' | 'light') => void;
  setPlatform: (platform: string) => void;
  setKeepInSync: (on: boolean) => void;
}

export const DEFAULT_PREFS: Prefs = {
  learningLanguage: 'en',
  nativeLanguage: '',
  recentLanguages: [],
  onboarded: false,
  learningMode: true,
  appearance: 'dark',
  platform: '',
  keepInSync: false,
};

const remember = (recent: string[], code: string) =>
  code ? [code, ...recent.filter((c) => c !== code)].slice(0, 5) : recent;

/** Version 0 stored a single `language`: that was the subtitle language, i.e. the learning one. */
export function migratePrefs(persisted: unknown, version: number): Prefs {
  const p = (persisted ?? {}) as Partial<Prefs> & { language?: string };
  if (version < 1) {
    const { language, ...rest } = p;
    return { ...DEFAULT_PREFS, ...rest, learningLanguage: language || DEFAULT_PREFS.learningLanguage };
  }
  return { ...DEFAULT_PREFS, ...p };
}

export const usePrefsStore = create<PrefsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_PREFS,
      setLearningLanguage: (code) =>
        set((s) => ({
          learningLanguage: code,
          // Learning and translation in the same language makes no sense: drop the translation.
          nativeLanguage: s.nativeLanguage === code ? '' : s.nativeLanguage,
          recentLanguages: remember(s.recentLanguages, code),
        })),
      setNativeLanguage: (code) =>
        set((s) => ({
          nativeLanguage: code === s.learningLanguage ? '' : code,
          recentLanguages: remember(s.recentLanguages, code),
        })),
      completeOnboarding: () => set({ onboarded: true }),
      setLearningMode: (learningMode) => set({ learningMode }),
      setAppearance: (appearance) => set({ appearance }),
      setPlatform: (platform) => set({ platform }),
      setKeepInSync: (keepInSync) => set({ keepInSync }),
    }),
    {
      name: 'puresubs-prefs',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      migrate: migratePrefs,
    },
  ),
);
