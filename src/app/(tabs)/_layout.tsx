import Ionicons from '@expo/vector-icons/Ionicons';
import { router, usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useRef } from 'react';
import type { ColorValue } from 'react-native';
import type { IconName } from '../../components/ui';
import { useAccountScope } from '../../store/accountScope';
import { useIntroStore } from '../../store/introStore';
import { needsOnboarding, usePrefsStore } from '../../store/prefsStore';
import { fonts, useColors } from '../../theme';

type IconProps = { color: ColorValue; focused: boolean };

function TabIcon({ name, active, color, focused }: IconProps & { name: IconName; active: IconName }) {
  return <Ionicons name={focused ? active : name} size={24} color={color as string} />;
}

const TAB_PATHS = ['/', '/search', '/library'];

/**
 * Ask the onboarding questions once per launch: always when signed out, and when signed in until the
 * account has answered them (see needsOnboarding). Waits for the account's saved preferences to load,
 * so returning users never see it flash. Signing in or out mid-session checks the new account.
 */
function useOnboardingOnLaunch() {
  const onboarded = usePrefsStore((st) => st.onboarded);
  const { ready, scope } = useAccountScope();
  // Onboarding is a native modal, which would cover the launch intro, so it waits for the intro to end.
  const introDone = useIntroStore((st) => st.done);
  // Only over the tabs themselves: never on top of another modal (sign-in, paywall) or the viewer.
  const onTabs = TAB_PATHS.includes(usePathname());
  /** Accounts already asked this launch, so skipping doesn't bring it straight back. */
  const asked = useRef(new Set<string>());
  useEffect(() => {
    if (!introDone || !ready || !onTabs || asked.current.has(scope)) return;
    asked.current.add(scope);
    if (needsOnboarding(scope, onboarded)) router.push('/onboarding');
  }, [introDone, ready, scope, onboarded, onTabs]);
}

export default function TabsLayout() {
  const colors = useColors();
  useOnboardingOnLaunch();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.tabBar, borderTopColor: colors.border },
        tabBarLabelStyle: { fontFamily: fonts.bodySemi, fontSize: 11 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Discover', tabBarIcon: (p) => <TabIcon {...p} name="home-outline" active="home" /> }}
      />
      <Tabs.Screen
        name="search"
        options={{ title: 'Search', tabBarIcon: (p) => <TabIcon {...p} name="search-outline" active="search" /> }}
      />
      <Tabs.Screen
        name="library"
        options={{ title: 'Library', tabBarIcon: (p) => <TabIcon {...p} name="bookmark-outline" active="bookmark" /> }}
      />
    </Tabs>
  );
}
