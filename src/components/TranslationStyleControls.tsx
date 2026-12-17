import { Text, View } from 'react-native';
import { COLOR_SWATCHES, useStyleStore } from '../store/styleStore';
import { createStyles, fonts } from '../theme';
import { Chip } from './ui';

const SIZES = [
  { label: 'Small', scale: 0.6 },
  { label: 'Medium', scale: 0.7 },
  { label: 'Large', scale: 0.8 },
];

/** Translation colours: the calm default plus the main swatches. */
const TRANSLATION_COLORS = [{ name: 'Grey', hex: '#B8B3AA' }, ...COLOR_SWATCHES];

/** Size, colour and position of the translation line. Shared by Settings and the viewer. */
export function TranslationStyleControls({ showColor = false }: { showColor?: boolean }) {
  const s = useS();
  const translation = useStyleStore((st) => st.translation);
  const update = useStyleStore((st) => st.updateTranslation);
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>Translation size</Text>
      <View style={s.chips}>
        {SIZES.map((z) => (
          <Chip
            key={z.label}
            label={z.label}
            selected={Math.abs(translation.sizeScale - z.scale) < 0.03}
            onPress={() => update({ sizeScale: z.scale })}
          />
        ))}
      </View>
      <Text style={s.label}>Translation position</Text>
      <View style={s.chips}>
        <Chip label="Below" selected={translation.position === 'below'} onPress={() => update({ position: 'below' })} />
        <Chip label="Above" selected={translation.position === 'above'} onPress={() => update({ position: 'above' })} />
      </View>
      {showColor && (
        <>
          <Text style={s.label}>Translation colour</Text>
          <View style={s.chips}>
            {TRANSLATION_COLORS.map((c) => (
              <Chip
                key={c.hex}
                label={c.name}
                selected={translation.color.toUpperCase() === c.hex}
                onPress={() => update({ color: c.hex })}
                textStyle={{ color: c.hex }}
              />
            ))}
          </View>
        </>
      )}
    </View>
  );
}

const useS = createStyles((colors) => ({
  label: { color: colors.textDim, fontFamily: fonts.bodySemi, fontSize: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
