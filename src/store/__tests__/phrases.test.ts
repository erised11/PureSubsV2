import { phraseFromCue, phrasesToCsv, searchPhrases, usePhrasesStore, type NewPhrase } from '../phrasesStore';

const line: NewPhrase = {
  libraryId: 'movie-1',
  title: 'La película',
  timeMs: 3_723_000,
  text: '¿Dónde estabas anoche?',
  translation: 'Where were you last night?',
  language: 'es',
  translationLanguage: 'en',
};

describe('phrasesStore', () => {
  beforeEach(() => usePhrasesStore.setState({ phrases: [] }));

  it('adds newest first and de-duplicates the same line', () => {
    const { add } = usePhrasesStore.getState();
    const a = add(line);
    add({ ...line, text: 'Otra cosa', translation: 'Something else' });
    const again = add(line);
    const list = usePhrasesStore.getState().phrases;
    expect(list).toHaveLength(2);
    expect(again.id).toBe(a.id);
    expect(list[0].id).toBe(a.id);
  });

  it('keeps a saved word separate from its whole line', () => {
    const { add } = usePhrasesStore.getState();
    add(line);
    add({ ...line, word: 'anoche', wordTranslation: 'last night' });
    expect(usePhrasesStore.getState().phrases).toHaveLength(2);
  });

  it('removes', () => {
    const p = usePhrasesStore.getState().add(line);
    usePhrasesStore.getState().remove(p.id);
    expect(usePhrasesStore.getState().phrases).toEqual([]);
  });
});

describe('searchPhrases', () => {
  const list = [
    { ...line, id: '1', createdAt: 1 },
    { ...line, id: '2', createdAt: 2, text: 'Hola', translation: 'Hello', title: 'Otra' },
  ];

  it('ignores case and accents and searches translations and titles', () => {
    expect(searchPhrases(list, 'DONDE').map((p) => p.id)).toEqual(['1']);
    expect(searchPhrases(list, 'hello').map((p) => p.id)).toEqual(['2']);
    expect(searchPhrases(list, 'pelicula').map((p) => p.id)).toEqual(['1']);
    expect(searchPhrases(list, '  ')).toHaveLength(2);
  });
});

describe('phrasesToCsv', () => {
  it('writes a header and quotes cells with commas, quotes and newlines', () => {
    const csv = phrasesToCsv([
      { ...line, id: '1', createdAt: 1, text: 'Sí, "claro"\nvamos', translation: 'Yes, sure' },
      { ...line, id: '2', createdAt: 2, word: 'anoche', wordTranslation: 'last night' },
    ]);
    const rows = csv.trim().split('\n');
    expect(rows[0]).toBe('Front,Back,Line,Translation,Title,Time');
    expect(rows[1]).toBe('"Sí, ""claro"" vamos","Yes, sure","Sí, ""claro"" vamos","Yes, sure",La película,1:02:03');
    expect(rows[2].startsWith('anoche,last night,¿Dónde estabas anoche?')).toBe(true);
  });
});

describe('phraseFromCue', () => {
  const item = { id: 'tv-1-s1e2', title: 'Show', subtitle: 'S1 · E2', language: 'es', secondary: { language: 'en' } };
  const cue = { index: 3, start: 61_000, end: 63_000, text: 'Hola,\n  ¿qué tal?', italic: false };
  const tr = { index: 4, start: 61_100, end: 63_000, text: 'Hi,\nhow are you?', italic: false };

  it('flattens lines and includes the episode in the title', () => {
    expect(phraseFromCue(item, cue, tr)).toEqual({
      libraryId: 'tv-1-s1e2',
      title: 'Show · S1 · E2',
      timeMs: 61_000,
      text: 'Hola, ¿qué tal?',
      translation: 'Hi, how are you?',
      language: 'es',
      translationLanguage: 'en',
      word: undefined,
      wordTranslation: undefined,
    });
  });

  it('works without a translation and with a saved word', () => {
    const p = phraseFromCue({ ...item, source: 'demo' }, cue, undefined, { word: 'Hola', translation: 'Hello' });
    expect(p).toMatchObject({ title: 'Show', translation: undefined, translationLanguage: undefined, word: 'Hola' });
  });
});
