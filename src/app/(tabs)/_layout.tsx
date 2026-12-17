import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import type { ColorValue } from 'react-native';
import type { IconName } from '../../components/ui';
import { usePrefsStore } from '../../store/prefsStore';
import { fonts, useColors } from '../../theme';

type IconProps = { color: ColorValue; focused: boolean };

function TabIcon({ name, active, color, focused }: IconProps & { name: IconName; active: IconName }) {
  return <Ionicons name={focused ? active : name} size={24} color={color as string} />;
}

/** Show onboarding once, after saved preferences have loaded (so returning users never see it flash). */
function useFirstLaunchOnboarding() {
  const onboarded = usePrefsStore((st) => st.onboarded);
  const [hydrated, setHydrated] = useState(() => usePrefsStore.persist.hasHydrated());
  useEffect(() => usePrefsStore.persist.onFinishHydration(() => setHydrated(true)), []);
  useEffect(() => {
    if (hydrated && !onboarded) router.push('/onboarding');
  }, [hydrated, onboarded]);
}

export default function TabsLayout() {
  const colors = useColors();
  useFirstLaunchOnboarding();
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
