import { inProgress, sortedItems, useLibraryStore } from '../libraryStore';
import { usePrefsStore } from '../prefsStore';
import { activePreset, BUILTIN_PRESETS, DEFAULT_STYLE, sanitizeStyle, useStyleStore } from '../styleStore';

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

describe('prefsStore', () => {
  it('remembers language and recent picks', () => {
    const { setLanguage } = usePrefsStore.getState();
    setLanguage('es');
    setLanguage('fr');
    setLanguage('es');
    expect(usePrefsStore.getState().language).toBe('es');
    expect(usePrefsStore.getState().recentLanguages.slice(0, 2)).toEqual(['es', 'fr']);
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
