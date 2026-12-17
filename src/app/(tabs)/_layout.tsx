import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ColorValue } from 'react-native';
import type { IconName } from '../../components/ui';
import { colors, fonts } from '../../theme';

type IconProps = { color: ColorValue; focused: boolean };

function TabIcon({ name, active, color, focused }: IconProps & { name: IconName; active: IconName }) {
  return <Ionicons name={focused ? active : name} size={24} color={color as string} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: 'rgba(18,18,23,0.98)', borderTopColor: colors.border },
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
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: (p) => <TabIcon {...p} name="settings-outline" active="settings" /> }}
      />
    </Tabs>
  );
}
