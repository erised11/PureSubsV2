import { createContext, useContext } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

type NamedStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

export interface Palette {
  scheme: 'dark' | 'light';
  bg: string;
  surface: string;
  surfaceRaised: string;
  /** Background of page sheets and floating panels. */
  sheet: string;
  border: string;
  borderStrong: string;
  text: string;
  textDim: string;
  textMuted: string;
  textFaint: string;
  accent: string;
  /** Accent used for text and small icons (stronger than `accent` on light backgrounds). */
  accentBright: string;
  accentInk: string;
  accentTint: string;
  success: string;
  danger: string;
  tabBar: string;
  black: string;
}

export const darkColors: Palette = {
  scheme: 'dark',
  bg: '#0B0B0F',
  surface: '#14141A',
  surfaceRaised: '#1A1A21',
  sheet: '#121217',
  border: '#23232B',
  borderStrong: '#2A2A33',
  text: '#F4F2EE',
  textDim: '#CFCBC2',
  textMuted: '#A7A39B',
  textFaint: '#8C887F',
  accent: '#F5A524',
  accentBright: '#FFC35C',
  accentInk: '#0B0B0F',
  accentTint: '#2A2113',
  success: '#7FD18B',
  danger: '#F07A6A',
  tabBar: 'rgba(18,18,23,0.98)',
  black: '#000000',
};

export const lightColors: Palette = {
  scheme: 'light',
  bg: '#F6F4EF',
  surface: '#FFFFFF',
  surfaceRaised: '#ECE9E2',
  sheet: '#F6F4EF',
  border: '#E3DFD6',
  borderStrong: '#D3CEC3',
  text: '#16151A',
  textDim: '#36342F',
  textMuted: '#625E56',
  textFaint: '#7A766D',
  accent: '#F0A020',
  accentBright: '#9A5A00',
  accentInk: '#16151A',
  accentTint: '#FBEBCB',
  success: '#2F8A47',
  danger: '#C2412F',
  tabBar: 'rgba(255,255,255,0.98)',
  black: '#000000',
};

export const paletteFor = (scheme: 'dark' | 'light') => (scheme === 'light' ? lightColors : darkColors);

/** The palette for the screens below. The app sets it from the user's appearance choice; the viewer overrides it. */
export const ThemeContext = createContext<Palette>(darkColors);

export const useColors = () => useContext(ThemeContext);

/**
 * Themed StyleSheet: `const useS = createStyles((colors) => ({ ... }))`, then `const s = useS()` in a
 * component. Each palette's sheet is built once.
 */
export function createStyles<T extends NamedStyles>(factory: (colors: Palette) => T): () => Readonly<T> {
  const cache = new Map<Palette, Readonly<T>>();
  return function useThemedStyles() {
    const c = useColors();
    const cached = cache.get(c);
    if (cached) return cached;
    const sheet = StyleSheet.create(factory(c));
    cache.set(c, sheet);
    return sheet;
  };
}

export const fonts = {
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_600SemiBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

export const radius = { sm: 10, md: 14, lg: 18, xl: 24, pill: 999 } as const;
