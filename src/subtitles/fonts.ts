import * as Font from 'expo-font';
import { useEffect, useState } from 'react';
import { Platform, type TextStyle } from 'react-native';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { Inter_400Regular_Italic } from '@expo-google-fonts/inter/400Regular_Italic';
import { Inter_700Bold_Italic } from '@expo-google-fonts/inter/700Bold_Italic';
import { Roboto_400Regular } from '@expo-google-fonts/roboto/400Regular';
import { Roboto_700Bold } from '@expo-google-fonts/roboto/700Bold';
import { Roboto_400Regular_Italic } from '@expo-google-fonts/roboto/400Regular_Italic';
import { Roboto_700Bold_Italic } from '@expo-google-fonts/roboto/700Bold_Italic';
import { OpenSans_400Regular } from '@expo-google-fonts/open-sans/400Regular';
import { OpenSans_700Bold } from '@expo-google-fonts/open-sans/700Bold';
import { OpenSans_400Regular_Italic } from '@expo-google-fonts/open-sans/400Regular_Italic';
import { OpenSans_700Bold_Italic } from '@expo-google-fonts/open-sans/700Bold_Italic';
import { Lato_400Regular } from '@expo-google-fonts/lato/400Regular';
import { Lato_700Bold } from '@expo-google-fonts/lato/700Bold';
import { Lato_400Regular_Italic } from '@expo-google-fonts/lato/400Regular_Italic';
import { Lato_700Bold_Italic } from '@expo-google-fonts/lato/700Bold_Italic';
import { Montserrat_400Regular } from '@expo-google-fonts/montserrat/400Regular';
import { Montserrat_700Bold } from '@expo-google-fonts/montserrat/700Bold';
import { Montserrat_400Regular_Italic } from '@expo-google-fonts/montserrat/400Regular_Italic';
import { Montserrat_700Bold_Italic } from '@expo-google-fonts/montserrat/700Bold_Italic';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { Poppins_400Regular_Italic } from '@expo-google-fonts/poppins/400Regular_Italic';
import { Poppins_700Bold_Italic } from '@expo-google-fonts/poppins/700Bold_Italic';
import { Nunito_400Regular } from '@expo-google-fonts/nunito/400Regular';
import { Nunito_700Bold } from '@expo-google-fonts/nunito/700Bold';
import { Nunito_400Regular_Italic } from '@expo-google-fonts/nunito/400Regular_Italic';
import { Nunito_700Bold_Italic } from '@expo-google-fonts/nunito/700Bold_Italic';
import { AtkinsonHyperlegible_400Regular } from '@expo-google-fonts/atkinson-hyperlegible/400Regular';
import { AtkinsonHyperlegible_700Bold } from '@expo-google-fonts/atkinson-hyperlegible/700Bold';
import { AtkinsonHyperlegible_400Regular_Italic } from '@expo-google-fonts/atkinson-hyperlegible/400Regular_Italic';
import { AtkinsonHyperlegible_700Bold_Italic } from '@expo-google-fonts/atkinson-hyperlegible/700Bold_Italic';
import { Lexend_400Regular } from '@expo-google-fonts/lexend/400Regular';
import { Lexend_700Bold } from '@expo-google-fonts/lexend/700Bold';
import { Merriweather_400Regular } from '@expo-google-fonts/merriweather/400Regular';
import { Merriweather_700Bold } from '@expo-google-fonts/merriweather/700Bold';
import { Merriweather_400Regular_Italic } from '@expo-google-fonts/merriweather/400Regular_Italic';
import { Merriweather_700Bold_Italic } from '@expo-google-fonts/merriweather/700Bold_Italic';
import { Lora_400Regular } from '@expo-google-fonts/lora/400Regular';
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold';
import { Lora_400Regular_Italic } from '@expo-google-fonts/lora/400Regular_Italic';
import { Lora_700Bold_Italic } from '@expo-google-fonts/lora/700Bold_Italic';
import { PlayfairDisplay_400Regular } from '@expo-google-fonts/playfair-display/400Regular';
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display/700Bold';
import { PlayfairDisplay_400Regular_Italic } from '@expo-google-fonts/playfair-display/400Regular_Italic';
import { PlayfairDisplay_700Bold_Italic } from '@expo-google-fonts/playfair-display/700Bold_Italic';
import { RobotoMono_400Regular } from '@expo-google-fonts/roboto-mono/400Regular';
import { RobotoMono_700Bold } from '@expo-google-fonts/roboto-mono/700Bold';
import { RobotoMono_400Regular_Italic } from '@expo-google-fonts/roboto-mono/400Regular_Italic';
import { RobotoMono_700Bold_Italic } from '@expo-google-fonts/roboto-mono/700Bold_Italic';
import { CourierPrime_400Regular } from '@expo-google-fonts/courier-prime/400Regular';
import { CourierPrime_700Bold } from '@expo-google-fonts/courier-prime/700Bold';
import { CourierPrime_400Regular_Italic } from '@expo-google-fonts/courier-prime/400Regular_Italic';
import { CourierPrime_700Bold_Italic } from '@expo-google-fonts/courier-prime/700Bold_Italic';
import { ComicNeue_400Regular } from '@expo-google-fonts/comic-neue/400Regular';
import { ComicNeue_700Bold } from '@expo-google-fonts/comic-neue/700Bold';
import { ComicNeue_400Regular_Italic } from '@expo-google-fonts/comic-neue/400Regular_Italic';
import { ComicNeue_700Bold_Italic } from '@expo-google-fonts/comic-neue/700Bold_Italic';

export type FontCategory = 'Sans' | 'Serif' | 'Easy reading' | 'Mono' | 'Fun' | 'iPhone';

interface CustomFamily {
  kind: 'custom';
  label: string;
  category: FontCategory;
  /** Average glyph width relative to font size, for line-wrap estimates. */
  widthFactor: number;
  regular: string;
  italic: string;
  bold: string;
  boldItalic: string;
  assets: Record<string, number>;
}

/** Fonts built into iOS: no download, weights/italics selected by the OS. */
interface SystemFamily {
  kind: 'system';
  label: string;
  category: FontCategory;
  widthFactor: number;
  /** iOS family name; undefined = the platform default (San Francisco on iOS). */
  family?: string;
}

export type FontFamily = CustomFamily | SystemFamily;

export const SUBTITLE_FONTS: Record<string, FontFamily> = {
  inter: {
    kind: 'custom',
    label: 'Inter',
    category: 'Sans',
    widthFactor: 0.53,
    regular: 'Inter_400Regular',
    italic: 'Inter_400Regular_Italic',
    bold: 'Inter_700Bold',
    boldItalic: 'Inter_700Bold_Italic',
    assets: { Inter_400Regular, Inter_700Bold, Inter_400Regular_Italic, Inter_700Bold_Italic },
  },
  roboto: {
    kind: 'custom',
    label: 'Roboto',
    category: 'Sans',
    widthFactor: 0.52,
    regular: 'Roboto_400Regular',
    italic: 'Roboto_400Regular_Italic',
    bold: 'Roboto_700Bold',
    boldItalic: 'Roboto_700Bold_Italic',
    assets: { Roboto_400Regular, Roboto_700Bold, Roboto_400Regular_Italic, Roboto_700Bold_Italic },
  },
  opensans: {
    kind: 'custom',
    label: 'Open Sans',
    category: 'Sans',
    widthFactor: 0.55,
    regular: 'OpenSans_400Regular',
    italic: 'OpenSans_400Regular_Italic',
    bold: 'OpenSans_700Bold',
    boldItalic: 'OpenSans_700Bold_Italic',
    assets: { OpenSans_400Regular, OpenSans_700Bold, OpenSans_400Regular_Italic, OpenSans_700Bold_Italic },
  },
  lato: {
    kind: 'custom',
    label: 'Lato',
    category: 'Sans',
    widthFactor: 0.51,
    regular: 'Lato_400Regular',
    italic: 'Lato_400Regular_Italic',
    bold: 'Lato_700Bold',
    boldItalic: 'Lato_700Bold_Italic',
    assets: { Lato_400Regular, Lato_700Bold, Lato_400Regular_Italic, Lato_700Bold_Italic },
  },
  montserrat: {
    kind: 'custom',
    label: 'Montserrat',
    category: 'Sans',
    widthFactor: 0.6,
    regular: 'Montserrat_400Regular',
    italic: 'Montserrat_400Regular_Italic',
    bold: 'Montserrat_700Bold',
    boldItalic: 'Montserrat_700Bold_Italic',
    assets: { Montserrat_400Regular, Montserrat_700Bold, Montserrat_400Regular_Italic, Montserrat_700Bold_Italic },
  },
  poppins: {
    kind: 'custom',
    label: 'Poppins',
    category: 'Sans',
    widthFactor: 0.6,
    regular: 'Poppins_400Regular',
    italic: 'Poppins_400Regular_Italic',
    bold: 'Poppins_700Bold',
    boldItalic: 'Poppins_700Bold_Italic',
    assets: { Poppins_400Regular, Poppins_700Bold, Poppins_400Regular_Italic, Poppins_700Bold_Italic },
  },
  nunito: {
    kind: 'custom',
    label: 'Nunito',
    category: 'Sans',
    widthFactor: 0.53,
    regular: 'Nunito_400Regular',
    italic: 'Nunito_400Regular_Italic',
    bold: 'Nunito_700Bold',
    boldItalic: 'Nunito_700Bold_Italic',
    assets: { Nunito_400Regular, Nunito_700Bold, Nunito_400Regular_Italic, Nunito_700Bold_Italic },
  },
  atkinson: {
    kind: 'custom',
    label: 'Atkinson Hyperlegible',
    category: 'Easy reading',
    widthFactor: 0.55,
    regular: 'AtkinsonHyperlegible_400Regular',
    italic: 'AtkinsonHyperlegible_400Regular_Italic',
    bold: 'AtkinsonHyperlegible_700Bold',
    boldItalic: 'AtkinsonHyperlegible_700Bold_Italic',
    assets: {
      AtkinsonHyperlegible_400Regular,
      AtkinsonHyperlegible_700Bold,
      AtkinsonHyperlegible_400Regular_Italic,
      AtkinsonHyperlegible_700Bold_Italic,
    },
  },
  lexend: {
    kind: 'custom',
    label: 'Lexend',
    category: 'Easy reading',
    widthFactor: 0.6,
    regular: 'Lexend_400Regular',
    italic: 'Lexend_400Regular',
    bold: 'Lexend_700Bold',
    boldItalic: 'Lexend_700Bold',
    assets: { Lexend_400Regular, Lexend_700Bold },
  },
  merriweather: {
    kind: 'custom',
    label: 'Merriweather',
    category: 'Serif',
    widthFactor: 0.6,
    regular: 'Merriweather_400Regular',
    italic: 'Merriweather_400Regular_Italic',
    bold: 'Merriweather_700Bold',
    boldItalic: 'Merriweather_700Bold_Italic',
    assets: {
      Merriweather_400Regular,
      Merriweather_700Bold,
      Merriweather_400Regular_Italic,
      Merriweather_700Bold_Italic,
    },
  },
  lora: {
    kind: 'custom',
    label: 'Lora',
    category: 'Serif',
    widthFactor: 0.54,
    regular: 'Lora_400Regular',
    italic: 'Lora_400Regular_Italic',
    bold: 'Lora_700Bold',
    boldItalic: 'Lora_700Bold_Italic',
    assets: { Lora_400Regular, Lora_700Bold, Lora_400Regular_Italic, Lora_700Bold_Italic },
  },
  playfair: {
    kind: 'custom',
    label: 'Playfair Display',
    category: 'Serif',
    widthFactor: 0.55,
    regular: 'PlayfairDisplay_400Regular',
    italic: 'PlayfairDisplay_400Regular_Italic',
    bold: 'PlayfairDisplay_700Bold',
    boldItalic: 'PlayfairDisplay_700Bold_Italic',
    assets: {
      PlayfairDisplay_400Regular,
      PlayfairDisplay_700Bold,
      PlayfairDisplay_400Regular_Italic,
      PlayfairDisplay_700Bold_Italic,
    },
  },
  mono: {
    kind: 'custom',
    label: 'Roboto Mono',
    category: 'Mono',
    widthFactor: 0.62,
    regular: 'RobotoMono_400Regular',
    italic: 'RobotoMono_400Regular_Italic',
    bold: 'RobotoMono_700Bold',
    boldItalic: 'RobotoMono_700Bold_Italic',
    assets: { RobotoMono_400Regular, RobotoMono_700Bold, RobotoMono_400Regular_Italic, RobotoMono_700Bold_Italic },
  },
  courier: {
    kind: 'custom',
    label: 'Courier Prime',
    category: 'Mono',
    widthFactor: 0.62,
    regular: 'CourierPrime_400Regular',
    italic: 'CourierPrime_400Regular_Italic',
    bold: 'CourierPrime_700Bold',
    boldItalic: 'CourierPrime_700Bold_Italic',
    assets: {
      CourierPrime_400Regular,
      CourierPrime_700Bold,
      CourierPrime_400Regular_Italic,
      CourierPrime_700Bold_Italic,
    },
  },
  comic: {
    kind: 'custom',
    label: 'Comic Neue',
    category: 'Fun',
    widthFactor: 0.52,
    regular: 'ComicNeue_400Regular',
    italic: 'ComicNeue_400Regular_Italic',
    bold: 'ComicNeue_700Bold',
    boldItalic: 'ComicNeue_700Bold_Italic',
    assets: { ComicNeue_400Regular, ComicNeue_700Bold, ComicNeue_400Regular_Italic, ComicNeue_700Bold_Italic },
  },
  system: { kind: 'system', label: 'San Francisco', category: 'iPhone', widthFactor: 0.53 },
  helvetica: {
    kind: 'system',
    label: 'Helvetica Neue',
    category: 'iPhone',
    widthFactor: 0.53,
    family: 'Helvetica Neue',
  },
  avenir: { kind: 'system', label: 'Avenir Next', category: 'iPhone', widthFactor: 0.55, family: 'Avenir Next' },
  georgia: { kind: 'system', label: 'Georgia', category: 'iPhone', widthFactor: 0.56, family: 'Georgia' },
  menlo: { kind: 'system', label: 'Menlo', category: 'iPhone', widthFactor: 0.62, family: 'Menlo' },
};

export type SubtitleFontKey = keyof typeof SUBTITLE_FONTS;
export const DEFAULT_FONT: SubtitleFontKey = 'inter';
export const FONT_CATEGORIES: FontCategory[] = ['Sans', 'Easy reading', 'Serif', 'Mono', 'Fun', 'iPhone'];

export function getFont(key: string): FontFamily {
  return SUBTITLE_FONTS[key] ?? SUBTITLE_FONTS[DEFAULT_FONT];
}

/** Fonts the app UI needs before first render. Subtitle fonts load on demand. */
export const FONT_ASSETS = {
  ...(SUBTITLE_FONTS.inter as CustomFamily).assets,
  Inter_500Medium,
  Inter_600SemiBold,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
};

/**
 * Text style for a font + bold/italic. Custom fonts ignore fontWeight/fontStyle on iOS, so we pick
 * the exact face; system fonts use fontWeight/fontStyle.
 */
export function fontStyleFor(key: string, bold: boolean, italic: boolean): TextStyle {
  const f = getFont(key);
  if (f.kind === 'system') {
    return {
      fontFamily: Platform.OS === 'ios' ? f.family : undefined,
      fontWeight: bold ? '700' : '400',
      fontStyle: italic ? 'italic' : 'normal',
    };
  }
  const face = bold && italic ? f.boldItalic : bold ? f.bold : italic ? f.italic : f.regular;
  return { fontFamily: face };
}

export function isFontReady(key: string): boolean {
  const f = getFont(key);
  return f.kind === 'system' || Object.keys(f.assets).every((n) => Font.isLoaded(n));
}

export async function loadSubtitleFont(key: string): Promise<void> {
  const f = getFont(key);
  if (f.kind === 'system' || isFontReady(key)) return;
  await Font.loadAsync(f.assets);
}

/** Loads the font if needed; returns true once it can be rendered. */
export function useSubtitleFont(key: string): boolean {
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const ready = loadedKey === key || isFontReady(key);
  useEffect(() => {
    if (isFontReady(key)) return;
    let alive = true;
    loadSubtitleFont(key)
      .then(() => alive && setLoadedKey(key))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return ready;
}

/** Load only the regular face of each font, for previews in the font picker. */
export async function loadFontPreviews(): Promise<void> {
  const map: Record<string, number> = {};
  for (const f of Object.values(SUBTITLE_FONTS)) {
    if (f.kind === 'custom' && !Font.isLoaded(f.regular)) map[f.regular] = f.assets[f.regular];
  }
  if (Object.keys(map).length) await Font.loadAsync(map);
}

export function previewStyleFor(key: string): TextStyle {
  const f = getFont(key);
  if (f.kind === 'system') return fontStyleFor(key, false, false);
  return Font.isLoaded(f.regular) ? { fontFamily: f.regular } : {};
}
