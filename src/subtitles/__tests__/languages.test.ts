import { languageName, LANGUAGES, searchLanguages } from '../languages';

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
});
