import { View } from 'react-native';
import { useColors } from '../theme';

// The app icon's "Wave + Lines" mark (assets/icon-source/icon.svg), in its own 100-unit grid.
// It spans x 15–85 and y 33–67 there; this draws only that box.
const BARS: { x: number; y: number; w: number; h: number; tone: 'wave' | 'line' | 'second'; opacity: number }[] = [
  { x: 15, y: 45, w: 5, h: 10, tone: 'wave', opacity: 0.6 },
  { x: 23, y: 38, w: 5, h: 24, tone: 'wave', opacity: 0.8 },
  { x: 31, y: 33, w: 5, h: 34, tone: 'wave', opacity: 1 },
  { x: 39, y: 41, w: 5, h: 18, tone: 'wave', opacity: 0.8 },
  { x: 50, y: 40, w: 35, h: 10, tone: 'line', opacity: 1 },
  { x: 50, y: 54, w: 25, h: 7, tone: 'second', opacity: 0.85 },
];

/** The PureSubs mark: a waveform turning into two subtitle lines. `width` sets its size. */
export function BrandMark({ width = 40 }: { width?: number }) {
  const colors = useColors();
  const u = width / 70;
  const tone = { wave: colors.accent, line: colors.text, second: colors.accent };
  return (
    <View style={{ width, height: 34 * u }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {BARS.map((b, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: (b.x - 15) * u,
            top: (b.y - 33) * u,
            width: b.w * u,
            height: b.h * u,
            borderRadius: (Math.min(b.w, b.h) * u) / 2,
            backgroundColor: tone[b.tone],
            opacity: b.opacity,
          }}
        />
      ))}
    </View>
  );
}
