import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef } from 'react';
import { Pressable, Text } from 'react-native';
import { createStyles, fonts, useColors } from '../theme';

/** Ignore taps for this long after unlocking: lifting the finger after the hold isn't a new tap. */
const UNLOCK_GRACE_MS = 800;

/**
 * Tap to lock; press and hold to unlock. Both handlers stay attached at all times: if the hold
 * handler were removed on unlock, the finger lifting afterwards would count as a tap and lock again.
 */
export function LockButton({
  locked,
  onLock,
  onUnlock,
  onLockedTap,
  bottom,
  now = Date.now,
}: {
  locked: boolean;
  onLock: () => void;
  onUnlock: () => void;
  /** A tap while locked: remind the user how to unlock. */
  onLockedTap: () => void;
  bottom: number;
  now?: () => number;
}) {
  const s = useS();
  const colors = useColors();
  const unlockedAt = useRef(-Infinity);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={locked ? 'Unlock screen' : 'Lock screen'}
      accessibilityHint={locked ? 'Press and hold to unlock' : 'Stops touches from showing the controls'}
      onPress={() => {
        if (now() - unlockedAt.current < UNLOCK_GRACE_MS) return;
        if (locked) onLockedTap();
        else onLock();
      }}
      onLongPress={() => {
        if (!locked) return;
        unlockedAt.current = now();
        onUnlock();
      }}
      delayLongPress={600}
      hitSlop={12}
      style={({ pressed }) => [s.btn, { bottom }, pressed && { backgroundColor: colors.surfaceRaised }]}
    >
      <Ionicons name={locked ? 'lock-closed' : 'lock-open-outline'} size={20} color={colors.textMuted} />
      {locked && <Text style={s.text}>Hold to unlock</Text>}
    </Pressable>
  );
}

const useS = createStyles((colors) => ({
  // Low-key so it doesn't draw the eye in a dark room, but easy to find and hit.
  btn: {
    position: 'absolute',
    right: 16,
    minWidth: 48,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    opacity: 0.85,
  },
  text: { color: colors.textMuted, fontFamily: fonts.bodySemi, fontSize: 13 },
}));
