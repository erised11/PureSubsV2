import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { createStyles, fonts } from '../theme';
import { IconButton } from './ui';

/** Title bar for pages pushed from a tab: back button and title. */
export function PageHeader({ title }: { title: string }) {
  const s = useS();
  return (
    <View style={s.bar}>
      <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} size={40} />
      <Text style={s.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      {/* Balances the back button so the title stays centred. */}
      <View style={{ width: 40 }} />
    </View>
  );
}

const useS = createStyles((colors) => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 8 },
  title: { flex: 1, textAlign: 'center', color: colors.text, fontFamily: fonts.display, fontSize: 18 },
}));
