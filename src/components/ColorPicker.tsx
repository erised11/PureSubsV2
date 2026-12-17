import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import { createStyles, fonts, radius } from '../theme';
import { hexToHsv, hsvToHex, normalizeHex, type HSV } from '../utils/color';

const HUES = ['#FF0000', '#FFFF00', '#00FF00', '#00FFFF', '#0000FF', '#FF00FF', '#FF0000'] as const;
const THUMB = 28;

/**
 * Full-spectrum picker: a saturation/brightness square, a hue bar and a hex field.
 * Uses plain touch responders so it works in Expo Go.
 */
export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const s = useS();
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(value));
  const [hexText, setHexText] = useState(value.toUpperCase());
  const [box, setBox] = useState({ w: 1, h: 1 });
  const [barW, setBarW] = useState(1);

  const commit = (next: HSV) => {
    setHsv(next);
    const hex = hsvToHex(next);
    setHexText(hex);
    onChange(hex);
  };

  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  const onSquare = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    commit({ ...hsv, s: clamp(locationX / box.w), v: 1 - clamp(locationY / box.h) });
  };
  const onBar = (e: GestureResponderEvent) => {
    commit({ ...hsv, h: clamp(e.nativeEvent.locationX / barW) * 359.9 });
  };
  const responder = (handler: (e: GestureResponderEvent) => void) => ({
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: handler,
    onResponderMove: handler,
  });

  const pureHue = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const current = hsvToHex(hsv);

  return (
    <View style={s.wrap}>
      <View
        testID="sv-square"
        accessibilityLabel="Saturation and brightness"
        style={[s.square, { backgroundColor: pureHue }]}
        onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        {...responder(onSquare)}
      >
        <LinearGradient
          pointerEvents="none"
          colors={['#FFFFFF', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', '#000000']} style={StyleSheet.absoluteFill} />
        <View
          pointerEvents="none"
          style={[
            s.thumb,
            { left: hsv.s * box.w - THUMB / 2, top: (1 - hsv.v) * box.h - THUMB / 2, backgroundColor: current },
          ]}
        />
      </View>

      <View
        testID="hue-bar"
        accessibilityLabel="Hue"
        style={s.bar}
        onLayout={(e) => setBarW(e.nativeEvent.layout.width)}
        {...responder(onBar)}
      >
        <LinearGradient
          pointerEvents="none"
          colors={HUES}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[StyleSheet.absoluteFill, { borderRadius: 14 }]}
        />
        <View pointerEvents="none" style={[s.barThumb, { left: (hsv.h / 360) * barW - 8, backgroundColor: pureHue }]} />
      </View>

      <View style={s.hexRow}>
        <View style={[s.preview, { backgroundColor: current }]} />
        <Text style={s.hexLabel}>Hex</Text>
        <TextInput
          accessibilityLabel="Hex color"
          value={hexText}
          onChangeText={(t) => {
            setHexText(t.toUpperCase());
            const hex = normalizeHex(t);
            if (hex) {
              setHsv(hexToHsv(hex));
              onChange(hex);
            }
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          style={s.hexInput}
        />
      </View>
    </View>
  );
}

const useS = createStyles((colors) => ({
  wrap: { gap: 18 },
  square: { height: 240, borderRadius: radius.lg, overflow: 'hidden' },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  bar: { height: 28, borderRadius: 14, justifyContent: 'center' },
  barThumb: {
    position: 'absolute',
    width: 16,
    height: 34,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  hexRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  preview: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: colors.borderStrong },
  hexLabel: { color: colors.textMuted, fontFamily: fonts.bodyMedium, fontSize: 14 },
  hexInput: {
    flex: 1,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 14,
    color: colors.text,
    fontFamily: fonts.bodySemi,
    fontSize: 16,
    letterSpacing: 1,
  },
}));
