import { isoLanguageName, languageForLocale, languageName, LANGUAGES, searchLanguages } from '../languages';

describe('languages', () => {
  it('has unique codes', () => {
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
  });

  it('searches English and native names, ignoring accents and case', () => {
    expect(searchLanguages('span').map((l) => l.code)).toEqual(['es']);
    expect(searchLanguages('espanol').map((l) => l.code)).toEqual(['es']);
    expect(searchLanguages('日本').map((l) => l.code)).toEqual(['ja']);
    expect(searchLanguages('PORT').map((l) => l.code)).toEqual(['pt-br', 'pt-pt']);
  });

  it('puts prefix matches first', () => {
    expect(searchLanguages('ma')[0].name.toLowerCase().startsWith('ma')).toBe(true);
  });

  it('returns everything for an empty query and names unknown codes', () => {
    expect(searchLanguages('  ')).toHaveLength(LANGUAGES.length);
    expect(languageName('xx')).toBe('XX');
    expect(languageName('ko')).toBe('Korean');
  });

  it('names plain TMDB codes without the region', () => {
    expect(isoLanguageName('es')).toBe('Spanish');
    expect(isoLanguageName('pt')).toBe('Portuguese');
    expect(isoLanguageName('zh')).toBe('Chinese');
    expect(isoLanguageName('xx')).toBe('XX');
  });

  it.each([
    ['en-US', 'en'],
    ['es_MX', 'es'],
    ['pt-BR', 'pt-br'],
    ['pt-PT', 'pt-pt'],
    ['zh-Hans-CN', 'zh-cn'],
    ['zh-Hant-TW', 'zh-tw'],
    ['nb-NO', 'no'],
    ['xx-YY', ''],
    ['', ''],
  ])('maps locale %s to %s', (locale, code) => {
    expect(languageForLocale(locale)).toBe(code);
  });
});
