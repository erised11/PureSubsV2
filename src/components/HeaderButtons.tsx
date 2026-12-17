import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { useAuthStore } from '../store/authStore';
import { usePrefsStore } from '../store/prefsStore';
import { createStyles, useColors } from '../theme';

/** Top-right button that opens the Account page (profile, settings). */
export function AccountButton() {
  const s = useS();
  const colors = useColors();
  const signedIn = useAuthStore((st) => st.status === 'signedIn');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Account and settings"
      onPress={() => router.push('/account')}
      hitSlop={6}
      style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={signedIn ? 'person-circle' : 'person-circle-outline'} size={26} color={colors.text} />
    </Pressable>
  );
}

/** Switches the app between dark and light (the subtitle viewer keeps its own colours). */
export function ThemeToggle() {
  const s = useS();
  const colors = useColors();
  const appearance = usePrefsStore((st) => st.appearance);
  const setAppearance = usePrefsStore((st) => st.setAppearance);
  const light = appearance === 'light';
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Light mode"
      accessibilityState={{ checked: light }}
      onPress={() => setAppearance(light ? 'dark' : 'light')}
      hitSlop={6}
      style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={light ? 'moon-outline' : 'sunny-outline'} size={21} color={colors.text} />
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
