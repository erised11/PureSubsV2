import { inProgress, sortedItems, useLibraryStore } from '../libraryStore';
import { GUEST_SCOPE } from '../accountScope';
import { DEFAULT_PREFS, migratePrefs, needsOnboarding, usePrefsStore } from '../prefsStore';
import {
  activePreset,
  BUILTIN_PRESETS,
  DEFAULT_STYLE,
  DEFAULT_TRANSLATION_STYLE,
  sanitizeStyle,
  translationLineStyle,
  useStyleStore,
} from '../styleStore';

describe('styleStore', () => {
  beforeEach(() => useStyleStore.getState().reset());

  it('updates and resets', () => {
    useStyleStore.getState().update({ font: 'mono', italic: true, color: '#9CCBFF' });
    expect(useStyleStore.getState().style).toMatchObject({
      font: 'mono',
      italic: true,
      color: '#9CCBFF',
      size: DEFAULT_STYLE.size,
    });
    useStyleStore.getState().reset();
    expect(useStyleStore.getState().style).toEqual(DEFAULT_STYLE);
  });

  it('clamps numeric settings to their limits', () => {
    expect(sanitizeStyle({ size: 200, maxLines: 0, maxWords: 99 })).toEqual({ size: 56, maxLines: 1, maxWords: 16 });
    expect(sanitizeStyle({ size: 20.6 })).toEqual({ size: 21 });
  });
});

describe('style presets', () => {
  beforeEach(() => useStyleStore.setState({ style: DEFAULT_STYLE, presets: [] }));

  it('applies built-in presets and detects the active one', () => {
    useStyleStore.getState().applyPreset('large');
    const { style, presets } = useStyleStore.getState();
    expect(style.font).toBe('atkinson');
    expect(activePreset(style, presets)?.id).toBe('large');
    useStyleStore.getState().update({ size: 20 });
    expect(activePreset(useStyleStore.getState().style, presets)).toBeUndefined();
  });

  it('saves, overwrites by name and deletes user presets', () => {
    const { update, savePreset } = useStyleStore.getState();
    update({ color: '#123456' });
    const p1 = savePreset('Night');
    update({ color: '#654321' });
    const p2 = savePreset('  night ');
    expect(p2.id).toBe(p1.id);
    expect(useStyleStore.getState().presets).toHaveLength(1);
    expect(useStyleStore.getState().presets[0].style.color).toBe('#654321');
    useStyleStore.getState().deletePreset(p1.id);
    expect(useStyleStore.getState().presets).toEqual([]);
  });

  it('never deletes built-ins and falls back for unknown fonts', () => {
    useStyleStore.getState().deletePreset('classic');
    expect(BUILTIN_PRESETS.some((p) => p.id === 'classic')).toBe(true);
    expect(sanitizeStyle({ font: 'not-a-font' }).font).toBe('inter');
  });
});

describe('translation style', () => {
  beforeEach(() => useStyleStore.setState({ translation: DEFAULT_TRANSLATION_STYLE }));

  it('clamps and normalizes updates', () => {
    const { updateTranslation } = useStyleStore.getState();
    updateTranslation({ sizeScale: 2, color: '#abcdef', position: 'above' });
    expect(useStyleStore.getState().translation).toEqual({ sizeScale: 0.9, color: '#ABCDEF', position: 'above' });
    updateTranslation({ sizeScale: 0.1 });
    expect(useStyleStore.getState().translation.sizeScale).toBe(0.5);
  });

  it('derives a smaller, calmer, unchunked line from the main style', () => {
    const main = { ...DEFAULT_STYLE, size: 30, bold: true, maxWords: 5, maxLines: 1 };
    expect(translationLineStyle(main, DEFAULT_TRANSLATION_STYLE)).toMatchObject({
      font: main.font,
      size: 21,
      color: DEFAULT_TRANSLATION_STYLE.color,
      bold: false,
      maxWords: 0,
      maxLines: 2,
    });
  });
});

describe('prefsStore', () => {
  beforeEach(() => usePrefsStore.setState(DEFAULT_PREFS));

  it('remembers languages and recent picks', () => {
    const { setLearningLanguage, setNativeLanguage } = usePrefsStore.getState();
    setLearningLanguage('es');
    setNativeLanguage('en');
    setLearningLanguage('fr');
    setLearningLanguage('es');
    expect(usePrefsStore.getState()).toMatchObject({ learningLanguage: 'es', nativeLanguage: 'en' });
    expect(usePrefsStore.getState().recentLanguages.slice(0, 3)).toEqual(['es', 'fr', 'en']);
  });

  it('never translates into the language being learned', () => {
    const { setLearningLanguage, setNativeLanguage } = usePrefsStore.getState();
    setLearningLanguage('es');
    setNativeLanguage('es');
    expect(usePrefsStore.getState().nativeLanguage).toBe('');
    setNativeLanguage('en');
    setLearningLanguage('en');
    expect(usePrefsStore.getState()).toMatchObject({ learningLanguage: 'en', nativeLanguage: '' });
  });

  it('lets subtitles-only users pick any language, and sorts out a clash when learning is turned on', () => {
    const { setLearningMode, setNativeLanguage } = usePrefsStore.getState();
    setLearningMode(false);
    setNativeLanguage('en'); // same as the default (unused) learning language
    expect(usePrefsStore.getState().nativeLanguage).toBe('en');
    setLearningMode(true);
    expect(usePrefsStore.getState()).toMatchObject({ learningMode: true, nativeLanguage: 'en', learningLanguage: 'es' });
  });

  it('migrates the single language of version 0 to the learning language', () => {
    expect(migratePrefs({ language: 'de', recentLanguages: ['de', 'fr'] }, 0)).toEqual({
      ...DEFAULT_PREFS,
      learningLanguage: 'de',
      recentLanguages: ['de', 'fr'],
    });
    expect(migratePrefs(undefined, 0)).toEqual(DEFAULT_PREFS);
    expect(migratePrefs({ learningLanguage: 'it', onboarded: true }, 1)).toMatchObject({
      learningLanguage: 'it',
      onboarded: true,
    });
  });

  it('asks the onboarding questions when signed out, or until a signed-in account answers them', () => {
    expect(needsOnboarding(GUEST_SCOPE, false)).toBe(true);
    expect(needsOnboarding(GUEST_SCOPE, true)).toBe(true);
    expect(needsOnboarding('user-1', false)).toBe(true);
    expect(needsOnboarding('user-1', true)).toBe(false);
  });
});

describe('libraryStore', () => {
  beforeEach(() => useLibraryStore.setState({ items: {} }));
  const base = {
    id: 'm-1',
    title: 'Film',
    release: 'r1',
    language: 'en',
    fileUri: 'file:///a.srt',
    durationMs: 100_000,
  };

  it('adds, saves progress, and keeps progress when re-added', () => {
    const { add, saveProgress } = useLibraryStore.getState();
    add(base);
    saveProgress('m-1', 40_000, 1500);
    add({ ...base, release: 'r2' });
    expect(useLibraryStore.getState().items['m-1']).toMatchObject({
      release: 'r2',
      positionMs: 40_000,
      offsetMs: 1500,
    });
  });

  const track = {
    language: 'en',
    release: 'r-en',
    fileUri: 'file:///b.srt',
    scale: 1,
    shiftMs: 2000,
    confident: false,
  };

  it('loads items saved before translations existed', () => {
    useLibraryStore.getState().add(base);
    expect(useLibraryStore.getState().items['m-1'].secondary).toBeUndefined();
  });

  it('sets, nudges, hides and clears a translation track', () => {
    const { add, setSecondary, nudgeSecondary, setHideSecondary } = useLibraryStore.getState();
    add(base);
    setSecondary('m-1', track);
    nudgeSecondary('m-1', 400);
    nudgeSecondary('m-1', 100);
    setHideSecondary('m-1', true);
    expect(useLibraryStore.getState().items['m-1']).toMatchObject({
      secondary: { ...track, shiftMs: 2500, confident: true },
      hideSecondary: true,
    });
    setSecondary('m-1', null);
    expect(useLibraryStore.getState().items['m-1'].secondary).toBeUndefined();
    // Unknown ids are ignored.
    nudgeSecondary('nope', 1);
    expect(useLibraryStore.getState().items.nope).toBeUndefined();
  });

  it('keeps the translation when the main track is re-downloaded', () => {
    const { add, setSecondary } = useLibraryStore.getState();
    add(base);
    setSecondary('m-1', track);
    add({ ...base, release: 'r2' });
    expect(useLibraryStore.getState().items['m-1'].secondary).toEqual(track);
  });

  it('removes items', () => {
    useLibraryStore.getState().add(base);
    useLibraryStore.getState().remove('m-1');
    expect(useLibraryStore.getState().items).toEqual({});
  });

  it('lists in-progress items, most recent first', () => {
    const { add, saveProgress } = useLibraryStore.getState();
    add({ ...base, id: 'a' });
    add({ ...base, id: 'b' });
    add({ ...base, id: 'c' });
    saveProgress('a', 50_000, 0);
    saveProgress('b', 99_000, 0); // finished
    const items = useLibraryStore.getState().items;
    items.a.updatedAt = 2;
    expect(inProgress(items).map((i) => i.id)).toEqual(['a']);
    expect(sortedItems({ x: { ...items.a, updatedAt: 1 }, y: { ...items.c, updatedAt: 5 } }).map((i) => i.id)).toEqual([
      'c',
      'a',
    ]);
  });
});
