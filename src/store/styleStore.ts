import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { registerScopedStore, scopedStorage } from './accountScope';
import { DEFAULT_FONT, SUBTITLE_FONTS } from '../subtitles/fonts';
import { isLightColor, normalizeHex } from '../utils/color';

export type SubtitlePosition = 'top' | 'middle' | 'bottom';

export interface SubtitleStyle {
  /** Key into SUBTITLE_FONTS. */
  font: string;
  size: number;
  /** 1–4 lines on screen. */
  maxLines: number;
  /** Words on screen at once; 0 = no limit. */
  maxWords: number;
  /** #RRGGBB */
  color: string;
  bold: boolean;
  italic: boolean;
  shadow: boolean;
  /** Draw a highlight box behind the text. */
  background: boolean;
  /** #RRGGBB colour of that box. */
  boxColor: string;
  /** #RRGGBB background of the whole subtitle screen (light screens get dark controls). */
  screenColor: string;
  position: SubtitlePosition;
}

/** How the translation (native-language) line looks relative to the main subtitle style. */
export interface TranslationStyle {
  /** Size relative to the main subtitle size. */
  sizeScale: number;
  /** #RRGGBB */
  color: string;
  /** Translation line below or above the main one. */
  position: 'below' | 'above';
}

export const DEFAULT_TRANSLATION_STYLE: TranslationStyle = { sizeScale: 0.7, color: '#B8B3AA', position: 'below' };
export const TRANSLATION_SCALE_LIMITS = { min: 0.5, max: 0.9 } as const;

export function sanitizeTranslation(patch: Partial<TranslationStyle>): Partial<TranslationStyle> {
  const out = { ...patch };
  if (out.sizeScale !== undefined)
    out.sizeScale =
      Math.round(Math.min(TRANSLATION_SCALE_LIMITS.max, Math.max(TRANSLATION_SCALE_LIMITS.min, out.sizeScale)) * 20) /
      20;
  if (out.color !== undefined) out.color = out.color.toUpperCase();
  if (out.position !== undefined && out.position !== 'above') out.position = 'below';
  return out;
}

/**
 * Style for the translation line: the main font, smaller, calmer color, never bold, and never
 * split into word chunks (it's a reference, so it should stay still).
 */
export function translationLineStyle(main: SubtitleStyle, t: TranslationStyle): SubtitleStyle {
  // The default grey is made for dark screens; on a light screen use a dark grey instead.
  const color =
    isLightColor(main.screenColor) && t.color.toUpperCase() === DEFAULT_TRANSLATION_STYLE.color ? '#55514A' : t.color;
  return {
    ...main,
    size: Math.max(12, Math.round(main.size * t.sizeScale)),
    color,
    bold: false,
    maxWords: 0,
    maxLines: Math.max(2, main.maxLines),
  };
}

export interface StylePreset {
  id: string;
  name: string;
  style: SubtitleStyle;
  builtIn?: boolean;
}

export const DEFAULT_STYLE: SubtitleStyle = {
  font: DEFAULT_FONT,
  size: 28,
  maxLines: 2,
  maxWords: 0,
  color: '#FFFFFF',
  bold: true,
  italic: false,
  shadow: true,
  background: false,
  boxColor: '#141418',
  screenColor: '#000000',
  position: 'middle',
};

export const BUILTIN_PRESETS: StylePreset[] = [
  { id: 'classic', name: 'Classic', builtIn: true, style: DEFAULT_STYLE },
  {
    id: 'theater',
    name: 'Dark theater',
    builtIn: true,
    style: { ...DEFAULT_STYLE, color: '#C9A15A', size: 26, shadow: false, bold: false },
  },
  {
    id: 'large',
    name: 'Large & clear',
    builtIn: true,
    style: { ...DEFAULT_STYLE, font: 'atkinson', size: 38, background: true, maxLines: 3 },
  },
  {
    id: 'oneline',
    name: 'One line',
    builtIn: true,
    style: { ...DEFAULT_STYLE, maxLines: 1, maxWords: 6, size: 30 },
  },
  {
    id: 'serif',
    name: 'Cinema serif',
    builtIn: true,
    style: { ...DEFAULT_STYLE, font: 'merriweather', color: '#F7E7C1', bold: false, size: 27 },
  },
  {
    id: 'paper',
    name: 'Paper',
    builtIn: true,
    style: { ...DEFAULT_STYLE, color: '#16151A', shadow: false, screenColor: '#F4F1EA' },
  },
  {
    id: 'highlight',
    name: 'Highlighter',
    builtIn: true,
    style: { ...DEFAULT_STYLE, color: '#000000', shadow: false, background: true, boxColor: '#FFD84D' },
  },
];

/** Screen backgrounds offered in the style editor. */
export const SCREEN_SWATCHES = [
  { name: 'Black', hex: '#000000' },
  { name: 'Charcoal', hex: '#1C1C22' },
  { name: 'Sepia', hex: '#F1E7D0' },
  { name: 'Paper', hex: '#F4F1EA' },
  { name: 'White', hex: '#FFFFFF' },
] as const;

/** Highlight colours for the box behind the text. */
export const BOX_SWATCHES = [
  { name: 'Dark', hex: '#141418' },
  { name: 'Yellow', hex: '#FFD84D' },
  { name: 'Green', hex: '#9FE3B4' },
  { name: 'Blue', hex: '#9CCBFF' },
  { name: 'Pink', hex: '#FFB3C7' },
  { name: 'White', hex: '#FFFFFF' },
] as const;

export const STYLE_LIMITS = {
  size: { min: 16, max: 56 },
  maxLines: { min: 1, max: 4 },
  maxWords: { min: 0, max: 16 },
} as const;

export const COLOR_SWATCHES = [
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Cream', hex: '#F7E7C1' },
  { name: 'Amber', hex: '#F5A524' },
  { name: 'Mint', hex: '#9FE3B4' },
  { name: 'Sky', hex: '#9CCBFF' },
  { name: 'Ink', hex: '#16151A' },
] as const;

interface StyleStore {
  style: SubtitleStyle;
  translation: TranslationStyle;
  presets: StylePreset[];
  update: (patch: Partial<SubtitleStyle>) => void;
  updateTranslation: (patch: Partial<TranslationStyle>) => void;
  reset: () => void;
  applyPreset: (id: string) => void;
  /** Save the current style as a named preset; a same-named user preset is overwritten. */
  savePreset: (name: string) => StylePreset;
  deletePreset: (id: string) => void;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));

export function sanitizeStyle(patch: Partial<SubtitleStyle>): Partial<SubtitleStyle> {
  const out = { ...patch };
  if (out.size !== undefined) out.size = clamp(out.size, STYLE_LIMITS.size.min, STYLE_LIMITS.size.max);
  if (out.maxLines !== undefined)
    out.maxLines = clamp(out.maxLines, STYLE_LIMITS.maxLines.min, STYLE_LIMITS.maxLines.max);
  if (out.maxWords !== undefined)
    out.maxWords = clamp(out.maxWords, STYLE_LIMITS.maxWords.min, STYLE_LIMITS.maxWords.max);
  if (out.font !== undefined && !SUBTITLE_FONTS[out.font]) out.font = DEFAULT_FONT;
  if (out.color !== undefined) out.color = out.color.toUpperCase();
  if (out.boxColor !== undefined) out.boxColor = normalizeHex(out.boxColor) ?? DEFAULT_STYLE.boxColor;
  if (out.screenColor !== undefined) out.screenColor = normalizeHex(out.screenColor) ?? DEFAULT_STYLE.screenColor;
  return out;
}

export function stylesEqual(a: SubtitleStyle, b: SubtitleStyle): boolean {
  return (Object.keys(DEFAULT_STYLE) as (keyof SubtitleStyle)[]).every((k) =>
    typeof a[k] === 'string' ? String(a[k]).toLowerCase() === String(b[k]).toLowerCase() : a[k] === b[k],
  );
}

/** All presets: built-ins first, then the user's. */
export function allPresets(userPresets: StylePreset[]): StylePreset[] {
  return [...BUILTIN_PRESETS, ...userPresets];
}

/** The preset matching the current style exactly, if any. */
export function activePreset(style: SubtitleStyle, userPresets: StylePreset[]): StylePreset | undefined {
  return allPresets(userPresets).find((p) => stylesEqual(p.style, style));
}

export const useStyleStore = create<StyleStore>()(
  persist(
    (set, get) => ({
      style: DEFAULT_STYLE,
      translation: DEFAULT_TRANSLATION_STYLE,
      presets: [],
      update: (patch) => set((s) => ({ style: { ...s.style, ...sanitizeStyle(patch) } })),
      updateTranslation: (patch) => set((s) => ({ translation: { ...s.translation, ...sanitizeTranslation(patch) } })),
      reset: () => set({ style: DEFAULT_STYLE }),
      applyPreset: (id) => {
        const p = allPresets(get().presets).find((x) => x.id === id);
        if (p) set({ style: { ...DEFAULT_STYLE, ...p.style } });
      },
      savePreset: (rawName) => {
        const name = rawName.trim() || 'My style';
        const existing = get().presets.find((p) => p.name.toLowerCase() === name.toLowerCase());
        const preset: StylePreset = { id: existing?.id ?? `user-${Date.now()}`, name, style: { ...get().style } };
        set((s) => ({
          presets: existing ? s.presets.map((p) => (p.id === existing.id ? preset : p)) : [...s.presets, preset],
        }));
        return preset;
      },
      deletePreset: (id) => set((s) => ({ presets: s.presets.filter((p) => p.id !== id) })),
    }),
    {
      name: 'puresubs-style',
      storage: createJSONStorage(() => scopedStorage),
      // Loaded per account by activateAccount().
      skipHydration: true,
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<StyleStore>;
        return {
          ...current,
          style: { ...DEFAULT_STYLE, ...sanitizeStyle(p.style ?? {}) },
          translation: { ...DEFAULT_TRANSLATION_STYLE, ...sanitizeTranslation(p.translation ?? {}) },
          presets: (p.presets ?? []).map((x) => ({ ...x, style: { ...DEFAULT_STYLE, ...sanitizeStyle(x.style) } })),
        };
      },
    },
  ),
);
registerScopedStore(useStyleStore);
