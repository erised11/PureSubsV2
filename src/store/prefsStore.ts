import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface PrefsStore {
  /** Preferred subtitle language (OpenSubtitles code). */
  language: string;
  /** Recently chosen languages, most recent first; shown as quick chips. */
  recentLanguages: string[];
  setLanguage: (code: string) => void;
}

export const usePrefsStore = create<PrefsStore>()(
  persist(
    (set) => ({
      language: 'en',
      recentLanguages: [],
      setLanguage: (code) =>
        set((s) => ({
          language: code,
          recentLanguages: [code, ...s.recentLanguages.filter((c) => c !== code)].slice(0, 5),
        })),
    }),
    { name: 'puresubs-prefs', storage: createJSONStorage(() => AsyncStorage) },
  ),
);
