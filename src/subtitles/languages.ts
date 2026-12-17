export interface Language {
  /** OpenSubtitles language code. */
  code: string;
  name: string;
  /** Name in the language itself, for searching and display. */
  native: string;
}

/** Shown as quick chips on the title screen. */
export const COMMON_LANGUAGE_CODES = ['en', 'es', 'fr', 'de', 'it', 'pt-br', 'ja', 'ko', 'zh-cn'];

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'de', name: 'German', native: 'Deutsch' },
  { code: 'it', name: 'Italian', native: 'Italiano' },
  { code: 'pt-br', name: 'Portuguese (Brazil)', native: 'Português (Brasil)' },
  { code: 'pt-pt', name: 'Portuguese (Portugal)', native: 'Português' },
  { code: 'nl', name: 'Dutch', native: 'Nederlands' },
  { code: 'ja', name: 'Japanese', native: '日本語' },
  { code: 'ko', name: 'Korean', native: '한국어' },
  { code: 'zh-cn', name: 'Chinese (Simplified)', native: '简体中文' },
  { code: 'zh-tw', name: 'Chinese (Traditional)', native: '繁體中文' },
  { code: 'ar', name: 'Arabic', native: 'العربية' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
  { code: 'uk', name: 'Ukrainian', native: 'Українська' },
  { code: 'pl', name: 'Polish', native: 'Polski' },
  { code: 'cs', name: 'Czech', native: 'Čeština' },
  { code: 'sk', name: 'Slovak', native: 'Slovenčina' },
  { code: 'hu', name: 'Hungarian', native: 'Magyar' },
  { code: 'ro', name: 'Romanian', native: 'Română' },
  { code: 'bg', name: 'Bulgarian', native: 'Български' },
  { code: 'el', name: 'Greek', native: 'Ελληνικά' },
  { code: 'tr', name: 'Turkish', native: 'Türkçe' },
  { code: 'he', name: 'Hebrew', native: 'עברית' },
  { code: 'fa', name: 'Persian', native: 'فارسی' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം' },
  { code: 'ur', name: 'Urdu', native: 'اردو' },
  { code: 'th', name: 'Thai', native: 'ไทย' },
  { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt' },
  { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia' },
  { code: 'ms', name: 'Malay', native: 'Bahasa Melayu' },
  { code: 'tl', name: 'Tagalog', native: 'Tagalog' },
  { code: 'sv', name: 'Swedish', native: 'Svenska' },
  { code: 'no', name: 'Norwegian', native: 'Norsk' },
  { code: 'da', name: 'Danish', native: 'Dansk' },
  { code: 'fi', name: 'Finnish', native: 'Suomi' },
  { code: 'is', name: 'Icelandic', native: 'Íslenska' },
  { code: 'et', name: 'Estonian', native: 'Eesti' },
  { code: 'lv', name: 'Latvian', native: 'Latviešu' },
  { code: 'lt', name: 'Lithuanian', native: 'Lietuvių' },
  { code: 'hr', name: 'Croatian', native: 'Hrvatski' },
  { code: 'sr', name: 'Serbian', native: 'Српски' },
  { code: 'sl', name: 'Slovenian', native: 'Slovenščina' },
  { code: 'bs', name: 'Bosnian', native: 'Bosanski' },
  { code: 'mk', name: 'Macedonian', native: 'Македонски' },
  { code: 'sq', name: 'Albanian', native: 'Shqip' },
  { code: 'ca', name: 'Catalan', native: 'Català' },
  { code: 'eu', name: 'Basque', native: 'Euskara' },
  { code: 'gl', name: 'Galician', native: 'Galego' },
  { code: 'ka', name: 'Georgian', native: 'ქართული' },
  { code: 'hy', name: 'Armenian', native: 'Հայերեն' },
  { code: 'sw', name: 'Swahili', native: 'Kiswahili' },
  { code: 'af', name: 'Afrikaans', native: 'Afrikaans' },
];

export function languageName(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.name ?? code.toUpperCase();
}

/** Name for a plain ISO 639-1 code from TMDB ("pt" → "Portuguese"), ignoring regional variants. */
export function isoLanguageName(iso: string): string {
  const exact = LANGUAGES.find((l) => l.code === iso);
  if (exact) return exact.name;
  const regional = LANGUAGES.find((l) => l.code.startsWith(`${iso}-`));
  return regional ? regional.name.replace(/\s*\(.*\)$/, '') : iso.toUpperCase();
}

/**
 * Best subtitle language for a device locale ("en-US" → "en", "pt-BR" → "pt-br", "zh-Hant-TW" → "zh-tw").
 * Returns '' when the language isn't one we know.
 */
export function languageForLocale(locale: string): string {
  const [lang, ...rest] = locale.toLowerCase().replace(/_/g, '-').split('-');
  if (!lang) return '';
  if (lang === 'zh') return rest.includes('hant') || rest.includes('tw') || rest.includes('hk') ? 'zh-tw' : 'zh-cn';
  if (lang === 'pt') return rest.includes('pt') ? 'pt-pt' : 'pt-br';
  if (lang === 'nb' || lang === 'nn') return 'no';
  return LANGUAGES.some((l) => l.code === lang) ? lang : '';
}

/** The device's own language, from the JS runtime's locale. */
export function deviceLanguage(): string {
  try {
    return languageForLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return '';
  }
}

/** Case- and accent-insensitive search on English name, native name and code. */
export function searchLanguages(query: string): Language[] {
  const fold = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const q = fold(query.trim());
  if (!q) return LANGUAGES;
  const hits = LANGUAGES.filter((l) => fold(l.name).includes(q) || fold(l.native).includes(q) || l.code === q);
  // Names that start with the query first.
  return hits.sort((a, b) => Number(!fold(a.name).startsWith(q)) - Number(!fold(b.name).startsWith(q)));
}
