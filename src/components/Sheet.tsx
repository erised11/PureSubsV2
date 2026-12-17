import type { ReactNode } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { createStyles, fonts } from '../theme';

/** iOS page-sheet modal with a title bar and a Done button. */
export function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const s = useS();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={s.root}>
        <View style={s.grabber} />
        <View style={s.header}>
          <Text style={s.title} accessibilityRole="header">
            {title}
          </Text>
          <Pressable accessibilityRole="button" onPress={onClose} hitSlop={10} style={s.done}>
            <Text style={s.doneText}>Done</Text>
          </Pressable>
        </View>
        {children}
      </View>
    </Modal>
  );
}

const useS = createStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.sheet },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.borderStrong,
    marginTop: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  title: { color: colors.text, fontFamily: fonts.display, fontSize: 20 },
  done: { paddingHorizontal: 4, paddingVertical: 4 },
  doneText: { color: colors.accent, fontFamily: fonts.bodyBold, fontSize: 16 },
}));
