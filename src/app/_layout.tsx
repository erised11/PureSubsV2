import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { prefetchProviders } from '../auth/cognito';
import { LaunchIntro } from '../components/LaunchIntro';
import { usePlusStore } from '../billing/plusStore';
import { configurePurchases } from '../billing/purchases';
import { useAuthStore } from '../store/authStore';
import { useIntroStore } from '../store/introStore';
import { FONT_ASSETS } from '../subtitles/fonts';
import { usePrefsStore } from '../store/prefsStore';
// Every per-account store registers on import, so all of them are known before the first account loads.
import '../store/favoritesStore';
import '../store/libraryStore';
import '../store/phrasesStore';
import '../store/styleStore';
import { paletteFor, ThemeContext } from '../theme';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 10 * 60_000, retry: 1 } },
});

export default function RootLayout() {
  const appearance = usePrefsStore((st) => st.appearance);
  const colors = paletteFor(appearance);
  const navTheme = useMemo(() => {
    const base = colors.scheme === 'light' ? DefaultTheme : DarkTheme;
    return {
      ...base,
      colors: { ...base.colors, background: colors.bg, card: colors.bg, primary: colors.accent, text: colors.text },
    };
  }, [colors]);
  const [fontsLoaded, fontError] = useFonts(FONT_ASSETS);
  const loadAuth = useAuthStore((s) => s.load);
  const startPlus = usePlusStore((s) => s.start);
  const introDone = useIntroStore((s) => s.done);
  const finishIntro = useIntroStore((s) => s.finish);

  useEffect(() => {
    configurePurchases();
    loadAuth().catch(() => {});
    prefetchProviders();
    return startPlus();
  }, [loadAuth, startPlus]);

  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <QueryClientProvider client={queryClient}>
        <ThemeContext.Provider value={colors}>
          <ThemeProvider value={navTheme}>
            <StatusBar style={colors.scheme === 'light' ? 'dark' : 'light'} />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="title/[type]/[id]" />
              <Stack.Screen name="settings/languages" />
              <Stack.Screen name="settings/subtitles" />
              <Stack.Screen name="account" />
              <Stack.Screen name="browse" />
              <Stack.Screen
                name="viewer/[id]"
                options={{ presentation: 'fullScreenModal', contentStyle: { backgroundColor: colors.black } }}
              />
              <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
              <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
              <Stack.Screen name="onboarding" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
            </Stack>
            {!introDone && <LaunchIntro onFinish={finishIntro} />}
          </ThemeProvider>
        </ThemeContext.Provider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
