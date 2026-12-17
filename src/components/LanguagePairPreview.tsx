import { View } from 'react-native';
import { useStyleStore } from '../store/styleStore';
import { sampleLines } from '../subtitles/demo';
import { createStyles, radius } from '../theme';
import { DualSubtitle } from './DualSubtitle';

/** An example line in the learner's two languages, drawn with their current subtitle styles. */
export function LanguagePairPreview({ learning, native }: { learning: string; native: string }) {
  const s = useS();
  const style = useStyleStore((st) => st.style);
  const translation = useStyleStore((st) => st.translation);
  const sample = sampleLines(learning, native);
  return (
    <View style={[s.preview, { backgroundColor: style.screenColor }]} testID="language-pair-preview">
      <DualSubtitle
        main={{ lines: [sample.main], italic: false, cue: null }}
        translation={sample.translation ? { lines: [sample.translation], italic: false, cue: null } : null}
        style={{ ...style, size: Math.min(style.size, 26), maxWords: 0 }}
        translationStyle={translation}
        hidden={false}
        revealed={false}
        onReveal={() => {}}
      />
    </View>
  );
}

const useS = createStyles((colors) => ({
  preview: { borderRadius: radius.lg, paddingVertical: 22, paddingHorizontal: 12 },
}));
