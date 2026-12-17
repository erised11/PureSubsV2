import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { DEFAULT_FONT, SUBTITLE_FONTS } from '../subtitles/fonts';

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
  background: boolean;
  position: SubtitlePosition;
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
];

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
] as const;

interface StyleStore {
  style: SubtitleStyle;
  presets: StylePreset[];
  update: (patch: Partial<SubtitleStyle>) => void;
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
      presets: [],
      update: (patch) => set((s) => ({ style: { ...s.style, ...sanitizeStyle(patch) } })),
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
      storage: createJSONStorage(() => AsyncStorage),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<StyleStore>;
        return {
          ...current,
          style: { ...DEFAULT_STYLE, ...sanitizeStyle(p.style ?? {}) },
          presets: (p.presets ?? []).map((x) => ({ ...x, style: { ...DEFAULT_STYLE, ...sanitizeStyle(x.style) } })),
        };
      },
    },
  ),
);
