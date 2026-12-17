import { LANGUAGES } from './languages';

/**
 * Subtitle language code for a TMDB ISO 639-1 audio code. Prefers the regional variant the user
 * already uses ("pt" + learning "pt-pt" → "pt-pt"), then an exact code, then the first regional one.
 * '' when we don't support the language.
 */
export function subtitleCodeForIso(iso: string | null | undefined, preferred: string[] = []): string {
  if (!iso) return '';
  const base = iso.toLowerCase();
  const mine = preferred.find((c) => c && (c === base || c.startsWith(`${base}-`)));
  if (mine) return mine;
  if (base === 'cn') return 'zh-cn'; // TMDB tags Cantonese films "cn"
  if (base === 'nb' || base === 'nn') return 'no';
  if (LANGUAGES.some((l) => l.code === base)) return base;
  return LANGUAGES.find((l) => l.code.startsWith(`${base}-`))?.code ?? '';
}

export interface TrackLanguages {
  /** The large subtitle line: the language of the film's audio, so it matches what you hear. */
  main: string;
  /** The smaller line underneath. '' = none. */
  translation: string;
}

/**
 * Default languages for a title.
 * Learning on: subtitles in the audio's language, translated into the language being learned; when
 * the audio already is the learning language, translated into the user's own language.
 * Learning off: one track in the user's own language.
 */
export function defaultTrackLanguages(opts: {
  /** TMDB original_language (ISO 639-1), when known. */
  audio: string | null | undefined;
  learning: string;
  native: string;
  learningMode: boolean;
}): TrackLanguages {
  const { learning, native, learningMode } = opts;
  const audio = subtitleCodeForIso(opts.audio, [learning, native]);
  if (!learningMode) return { main: native || audio || learning, translation: '' };
  const main = audio || learning;
  const translation = main === learning ? native : learning;
  return { main, translation: translation === main ? '' : translation };
}
