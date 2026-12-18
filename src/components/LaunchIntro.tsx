import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { darkColors, fonts } from '../theme';

const WORD = 'PURESUBS';
const BG = darkColors.bg; // matches the native splash, so the hand-off is invisible

/**
 * The cold-start intro, drawn over the app as it loads.
 *
 * A projector-amber subtitle line draws across a dark screen, PURESUBS rises up from behind it letter
 * by letter. Then the camera pushes into the wordmark while the screen splits open along the subtitle
 * line, like letterbox bars, and the app shows through. A tap skips ahead to the push-in. With Reduce Motion on, it simply fades.
 */
export function LaunchIntro({ onFinish }: { onFinish: () => void }) {
  const { width, height } = useWindowDimensions();
  const fontSize = Math.min(width * 0.135, 76);
  const lineH = Math.round(fontSize * 1.18);

  const [{ beam, letters, zoom, open, fade }] = useState(() => ({
    beam: new Animated.Value(0),
    letters: WORD.split('').map(() => new Animated.Value(0)),
    zoom: new Animated.Value(0),
    open: new Animated.Value(0),
    fade: new Animated.Value(1),
  }));

  const intro = useRef<Animated.CompositeAnimation | null>(null);
  const leaving = useRef(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);

  const finish = useRef(onFinish);
  useEffect(() => {
    finish.current = onFinish;
  }, [onFinish]);

  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    intro.current?.stop();
    Animated.parallel([
      Animated.timing(zoom, { toValue: 1, duration: 800, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(open, {
        toValue: 1,
        duration: 620,
        delay: 180,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => finish.current());
  };

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => !cancelled && setReduceMotion(reduce));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (reduceMotion === null) return;
    if (reduceMotion) {
      [beam, ...letters].forEach((v) => v.setValue(1));
      leaving.current = true;
      const a = Animated.sequence([
        Animated.delay(700),
        Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]);
      a.start(() => finish.current());
      return () => a.stop();
    }
    const t = (v: Animated.Value, duration: number, delay: number, easing = Easing.out(Easing.cubic)) =>
      Animated.timing(v, { toValue: 1, duration, delay, easing, useNativeDriver: true });
    intro.current = Animated.parallel([
      t(beam, 520, 80),
      ...letters.map((v, i) => t(v, 460, 300 + i * 55, Easing.out(Easing.exp))),
    ]);
    intro.current.start(({ finished }) => {
      if (finished) setTimeout(leave, 700);
    });
    return () => intro.current?.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  // The wordmark's subtitle line sits on the screen's center line, where the screen splits open.
  const half = height / 2;
  const wordTop = half - lineH - 10;

  const wordStyle = {
    opacity: zoom.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0] }),
    transform: [{ scale: zoom.interpolate({ inputRange: [0, 1], outputRange: [1, 16] }) }],
  };

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { opacity: fade }]}
      accessible
      accessibilityLabel="PureSubs"
      accessibilityHint="Tap to skip"
    >
      <Animated.View
        style={[
          styles.bar,
          { top: 0, height: half + 1 },
          { transform: [{ translateY: open.interpolate({ inputRange: [0, 1], outputRange: [0, -half - 1] }) }] },
        ]}
      />
      <Animated.View
        style={[
          styles.bar,
          { top: half, height: half + 1 },
          { transform: [{ translateY: open.interpolate({ inputRange: [0, 1], outputRange: [0, half + 1] }) }] },
        ]}
      />

      <Pressable style={StyleSheet.absoluteFill} onPress={leave}>
        <Animated.View style={[styles.word, { top: wordTop }, wordStyle]}>
          <View style={styles.row}>
            {WORD.split('').map((ch, i) => (
              <View key={i} style={{ height: lineH, overflow: 'hidden' }}>
                <Animated.Text
                  style={[
                    styles.letter,
                    {
                      fontSize,
                      lineHeight: lineH,
                      color: darkColors.text,
                      opacity: letters[i],
                      transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [lineH, 0] }) }],
                    },
                  ]}
                >
                  {ch}
                </Animated.Text>
              </View>
            ))}
          </View>
          <Animated.View style={[styles.beam, { opacity: beam, transform: [{ scaleX: beam }] }]} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, backgroundColor: BG },
  word: { position: 'absolute', alignSelf: 'center', alignItems: 'stretch' },
  row: { flexDirection: 'row' },
  letter: {
    fontFamily: fonts.display,
    letterSpacing: 1,
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : null),
  },
  beam: {
    height: 3,
    marginTop: 8,
    borderRadius: 2,
    backgroundColor: darkColors.accent,
    shadowColor: darkColors.accent,
    shadowOpacity: 0.9,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
});
