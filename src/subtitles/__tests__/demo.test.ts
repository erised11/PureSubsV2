import { DEMO_LANGUAGES, DEMO_SCRIPTS, demoFor, demoLanguages, sampleLines, SAMPLE_LINES } from '../demo';
import { COMMON_LANGUAGE_CODES } from '../languages';
import { parseSubtitles } from '../parse';

describe('demo scripts', () => {
  it('exist for every common language, with matching line counts and italics', () => {
    expect([...DEMO_LANGUAGES].sort()).toEqual([...COMMON_LANGUAGE_CODES].sort());
    expect(Object.keys(SAMPLE_LINES).sort()).toEqual([...COMMON_LANGUAGE_CODES].sort());
    for (const code of DEMO_LANGUAGES) {
      const cues = parseSubtitles(demoFor(code, '').srt);
      expect(cues).toHaveLength(DEMO_SCRIPTS.en.length);
      expect(cues.map((c) => c.italic)).toEqual(DEMO_SCRIPTS.en.map((_, i) => i === 4));
    }
  });
});

describe('demoLanguages', () => {
  it.each([
    // learning, native → shown pair
    ['de', 'en', { learning: 'de', native: 'en' }],
    ['es', 'fr', { learning: 'es', native: 'fr' }],
    ['de', '', { learning: 'de', native: 'en' }],
    ['pt-pt', 'en', { learning: 'pt-br', native: 'en' }],
    // No script for Dutch: fall back to English, or Spanish for English speakers.
    ['nl', 'de', { learning: 'en', native: 'de' }],
    ['nl', 'en', { learning: 'es', native: 'en' }],
    // A native language we don't have gets an English translation…
    ['de', 'sv', { learning: 'de', native: 'en' }],
    // …unless that would repeat the learning language.
    ['en', 'sv', { learning: 'en', native: null }],
    ['en', '', { learning: 'en', native: 'es' }],
  ])('learning %s, speaking %s', (learning, native, expected) => {
    expect(demoLanguages(learning, native)).toEqual(expected);
  });
});

describe('demoFor', () => {
  it('builds a German demo with an English translation', () => {
    const d = demoFor('de', 'en');
    expect(d.meta).toMatchObject({ id: 'demo', language: 'de', subtitle: 'A one-minute tour · German with English' });
    expect(parseSubtitles(d.srt)[0].text).toBe('Willkommen bei PureSubs.');
    expect(d.translation?.language).toBe('en');
    expect(parseSubtitles(d.translation!.content)[0].text).toBe('Welcome to PureSubs.');
  });

  it('gives sample lines in the learner’s languages', () => {
    expect(sampleLines('de', 'en')).toEqual({
      main: 'Wo warst du gestern Abend?',
      translation: 'Where were you last night?',
    });
    expect(sampleLines('en', 'sv').translation).toBeNull();
  });
});
