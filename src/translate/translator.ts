/** Translates words and short phrases. The real one uses Apple's on-device Translation (dev build only). */
export interface Translator {
  /** Whether this build can translate at all. */
  isAvailable(): boolean;
  /** Translate `text` from one language code to another. */
  translate(text: string, from: string, to: string): Promise<string>;
  /** Open the system dictionary for a word, if the build supports it. */
  lookUp?(word: string): Promise<void>;
}

/** Used in Expo Go and tests until the native module exists. */
export const unavailableTranslator: Translator = {
  isAvailable: () => false,
  translate: async () => {
    throw new Error('Word translation needs the full PureSubs app.');
  },
};

let current: Translator = unavailableTranslator;

export function getTranslator(): Translator {
  return current;
}

/** Swap the implementation (the native one in dev builds, fakes in tests). */
export function setTranslator(t: Translator): void {
  current = t;
}
