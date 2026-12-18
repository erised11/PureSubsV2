import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { GUEST_SCOPE, registerScopedStore, scopedStorage } from './accountScope';

export interface Prefs {
  /** The language being learned (OpenSubtitles code). Usually the film's audio; shown large on top. */
  learningLanguage: string;
  /** The viewer's own language, shown as the translation line. '' = no translation. */
  nativeLanguage: string;
  /** Recently chosen languages, most recent first; shown as quick chips. */
  recentLanguages: string[];
  /** Whether the onboarding questions were answered (finished, not skipped). */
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
  appearance: 'light',
  platform: '',
  keepInSync: false,
};

/**
 * Whether to ask the onboarding questions on this launch: always when nobody is signed in, and for a
 * signed-in account until it has answered them (skipping asks again next launch).
 */
export const needsOnboarding = (scope: string, onboarded: boolean) => scope === GUEST_SCOPE || !onboarded;

/** A learning language that isn't `native`, for when the two would clash. */
export const otherLanguage = (native: string) => (native === 'es' ? 'en' : 'es');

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
          // (Without language learning the learning language isn't used, so there's no clash.)
          nativeLanguage: s.learningMode && s.nativeLanguage === code ? '' : s.nativeLanguage,
          recentLanguages: remember(s.recentLanguages, code),
        })),
      setNativeLanguage: (code) =>
        set((s) => ({
          nativeLanguage: s.learningMode && code === s.learningLanguage ? '' : code,
          recentLanguages: remember(s.recentLanguages, code),
        })),
      completeOnboarding: () => set({ onboarded: true }),
      setLearningMode: (learningMode) =>
        set((s) =>
          // Subtitles-only users may have set their own language to the (unused) learning one: keep
          // their language and move the learning one, rather than losing the translation line.
          learningMode && s.nativeLanguage && s.nativeLanguage === s.learningLanguage
            ? { learningMode, learningLanguage: otherLanguage(s.nativeLanguage) }
            : { learningMode },
        ),
      setAppearance: (appearance) => set({ appearance }),
      setPlatform: (platform) => set({ platform }),
      setKeepInSync: (keepInSync) => set({ keepInSync }),
    }),
    {
      name: 'puresubs-prefs',
      version: 1,
      storage: createJSONStorage(() => scopedStorage),
      // Loaded per account by activateAccount().
      skipHydration: true,
      migrate: migratePrefs,
    },
  ),
);
registerScopedStore(usePrefsStore);
