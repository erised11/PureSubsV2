import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, Text } from 'react-native';
import { STREAMING_PLATFORMS } from '../subtitles/platforms';
import { createStyles, fonts, radius, useColors } from '../theme';
import { Sheet } from './Sheet';

const OPTIONS = [{ id: '', name: 'Anywhere / not sure' }, ...STREAMING_PLATFORMS];

/** "Where are you watching?" Subtitles ripped from that service match its timing best. */
export function PlatformSheet({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  const s = useS();
  const colors = useColors();
  return (
    <Sheet visible={visible} title="Where do you watch?" onClose={onClose}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 40 }}>
        <Text style={s.hint}>
          Subtitles made from the same service line up best with what you’re watching. We’ll recommend those first.
        </Text>
        {OPTIONS.map((p) => {
          const selected = p.id === value;
          return (
            <Pressable
              key={p.id || 'any'}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                onSelect(p.id);
                onClose();
              }}
              style={[s.row, selected && s.rowOn]}
            >
              <Text style={s.name}>{p.name}</Text>
              {selected && <Ionicons name="checkmark-circle" size={22} color={colors.accent} />}
            </Pressable>
          );
        })}
      </ScrollView>
    </Sheet>
  );
}

const useS = createStyles((colors) => ({
  hint: { color: colors.textMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20, marginBottom: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: radius.md,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  rowOn: { backgroundColor: colors.accentTint, borderColor: colors.accent },
  name: { color: colors.text, fontFamily: fonts.bodySemi, fontSize: 16 },
}));
