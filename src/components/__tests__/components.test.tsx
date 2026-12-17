import { fireEvent, render, screen } from '@testing-library/react-native';
import { BUILTIN_PRESETS, DEFAULT_STYLE, useStyleStore } from '../../store/styleStore';
import type { Cue } from '../../subtitles/types';
import { StylePanel } from '../StylePanel';
import { PosterCard, POSTER_W } from '../PosterCard';
import { PREVIEW_HEIGHT, StylePreview, SubtitleText } from '../SubtitleText';
import { SyncSheet, TapSyncSheet } from '../SyncSheet';

jest.mock('@react-native-community/slider', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { View } = require('react-native');
  const MockSlider = (props: object) => <View testID="slider" {...props} />;
  return MockSlider;
});

const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));

describe('SubtitleText', () => {
  it('renders each line with the chosen face, size and color', async () => {
    await render(
      <SubtitleText
        lines={['Hello', 'world']}
        style={{ ...DEFAULT_STYLE, font: 'merriweather', bold: false, italic: true, size: 30, color: '#9CCBFF' }}
      />,
    );
    const line = screen.getByText('Hello');
    expect(screen.getByText('world')).toBeTruthy();
    expect(flat(line.props.style)).toMatchObject({
      fontFamily: 'Merriweather_400Regular_Italic',
      fontSize: 30,
      color: '#9CCBFF',
    });
  });

  it('renders each line as exactly one line, shrinking rather than wrapping', async () => {
    await render(<SubtitleText lines={['A fairly long subtitle line']} style={DEFAULT_STYLE} />);
    const line = screen.getByText('A fairly long subtitle line');
    expect(line.props.numberOfLines).toBe(1);
    expect(line.props.adjustsFontSizeToFit).toBe(true);
  });

  it('uses italic for wholly-italic cues even if style is upright', async () => {
    await render(<SubtitleText lines={['Voice']} style={{ ...DEFAULT_STYLE, bold: true }} forceItalic />);
    expect(flat(screen.getByText('Voice').props.style).fontFamily).toBe('Inter_700Bold_Italic');
  });

  it('renders nothing for an empty cue', async () => {
    await render(<SubtitleText lines={[]} style={DEFAULT_STYLE} />);
    expect(screen.queryByTestId('subtitle-text')).toBeNull();
  });
});

describe('StylePanel', () => {
  beforeEach(() => useStyleStore.getState().reset());

  it('updates the store from font, lines, color, toggle and position controls', async () => {
    await render(<StylePanel />);
    await fireEvent.press(screen.getByLabelText(/^Font: Inter/));
    await fireEvent.press(screen.getByLabelText('Lato'));
    await fireEvent.press(screen.getByText('3'));
    await fireEvent.press(screen.getByLabelText('Amber text'));
    await fireEvent.press(screen.getByLabelText('Italic'));
    await fireEvent.press(screen.getByLabelText('Highlight behind the text'));
    await fireEvent.press(screen.getByLabelText('Yellow highlight'));
    await fireEvent.press(screen.getByText('Bottom'));
    expect(useStyleStore.getState().style).toMatchObject({
      font: 'lato',
      maxLines: 3,
      color: '#F5A524',
      italic: true,
      background: true,
      boxColor: '#FFD84D',
      position: 'bottom',
    });
  });

  it('switching to a light screen turns white text dark so it stays readable', async () => {
    await render(<StylePanel />);
    await fireEvent.press(screen.getByLabelText('Paper screen'));
    expect(useStyleStore.getState().style).toMatchObject({ screenColor: '#F4F1EA', color: '#16151A', shadow: false });
    await fireEvent.press(screen.getByLabelText('Black screen'));
    expect(useStyleStore.getState().style).toMatchObject({ screenColor: '#000000', color: '#FFFFFF', shadow: true });
  });

  it('saves the current style as a preset and re-applies it', async () => {
    await render(<StylePanel />);
    await fireEvent.press(screen.getByLabelText('Amber text'));
    await fireEvent.press(screen.getByText('Save current'));
    await fireEvent.changeText(screen.getByLabelText('Preset name'), 'Movie night');
    await fireEvent.press(screen.getByText('Save'));
    expect(useStyleStore.getState().presets.map((p) => p.name)).toEqual(['Movie night']);
    await fireEvent.press(screen.getByText('Large & clear'));
    expect(useStyleStore.getState().style.font).toBe('atkinson');
    await fireEvent.press(screen.getByText('Movie night'));
    expect(useStyleStore.getState().style).toMatchObject({ color: '#F5A524', font: 'inter' });
  });

  it('opens the custom color picker and accepts a hex value', async () => {
    await render(<StylePanel />);
    await fireEvent.press(screen.getByLabelText('Custom color'));
    await fireEvent.changeText(screen.getByLabelText('Hex color'), '#12ab9F');
    expect(useStyleStore.getState().style.color).toBe('#12AB9F');
  });

  it('maps the words slider max to "no limit"', async () => {
    await render(<StylePanel />);
    const words = screen.getAllByTestId('slider').find((s) => s.props.accessibilityLabel === 'Words')!;
    await fireEvent(words, 'onValueChange', 5);
    expect(useStyleStore.getState().style.maxWords).toBe(5);
    await fireEvent(words, 'onValueChange', 17);
    expect(useStyleStore.getState().style.maxWords).toBe(0);
  });
});

describe('StylePreview', () => {
  it('honours the words-per-screen limit', async () => {
    await render(<StylePreview style={{ ...DEFAULT_STYLE, maxWords: 3 }} text="one two three four five six seven" />);
    const shown = screen
      .getAllByText(/./)
      .map((t) => String(t.props.children))
      .join(' ');
    expect(shown).toBe('one two three');
    expect(screen.getByLabelText('Part 1 of 3')).toBeTruthy();
  });

  it('keeps a fixed height and scales big text down instead of growing', async () => {
    const big = BUILTIN_PRESETS.find((p) => p.id === 'large')!.style;
    await render(<StylePreview style={{ ...big, size: 56, maxLines: 4 }} />);
    expect(flat(screen.getByTestId('style-preview').props.style).height).toBe(PREVIEW_HEIGHT);
    const scale = flat(screen.getByTestId('style-preview-content').props.style).transform[0].scale;
    expect(scale).toBeLessThan(1);
    expect(screen.getByText('Shown smaller to fit')).toBeTruthy();
  });

  it('never shows more lines than the Lines setting', async () => {
    const big = BUILTIN_PRESETS.find((p) => p.id === 'large')!.style; // 3 lines, size 38, bold, box
    await render(<StylePreview style={big} />);
    const lines = screen.getByTestId('subtitle-text').children;
    expect(lines.length).toBeLessThanOrEqual(3);
  });

  it('shows the whole line when there is no limit', async () => {
    await render(<StylePreview style={{ ...DEFAULT_STYLE, maxWords: 0, maxLines: 4 }} text="one two three four" />);
    // All words on screen at once (wrapped across lines as needed), no cycling dots.
    const shown = screen
      .getByTestId('subtitle-text')
      .children.map((c) => (c as unknown as { props: { children: string } }).props.children);
    expect(shown.join(' ')).toBe('one two three four');
    expect(screen.queryByLabelText(/^Part /)).toBeNull();
  });
});

describe('PosterCard', () => {
  it('keeps a fixed width so long titles truncate instead of widening the rail', async () => {
    const item = {
      id: 1,
      type: 'movie' as const,
      title: 'An Extremely Long Movie Title That Would Not Fit',
      year: '2024',
      overview: '',
      posterPath: null,
      backdropPath: null,
      rating: 7,
    };
    await render(<PosterCard item={item} />);
    const card = screen.getByLabelText(`${item.title}, 2024`);
    expect(flat(card.props.style).width).toBe(POSTER_W);
    expect(screen.getAllByText(item.title).some((t) => t.props.numberOfLines === 1)).toBe(true);
  });
});

describe('SyncSheet', () => {
  const handlers = {
    onCancel: jest.fn(),
    onDone: jest.fn(),
    onUndo: jest.fn(),
    onRetry: jest.fn(),
    onTapSync: jest.fn(),
  };

  it('shows listening state with cancel', async () => {
    await render(<SyncSheet phase={{ kind: 'listening' }} {...handlers} />);
    expect(screen.getByText('Listening…')).toBeTruthy();
    await fireEvent.press(screen.getByText('Cancel'));
    expect(handlers.onCancel).toHaveBeenCalled();
  });

  it('shows the jump and confidence on success, with undo', async () => {
    await render(
      <SyncSheet
        phase={{
          kind: 'success',
          jumpMs: 12_400,
          result: { mediaAtRecordingStart: 1, confidence: 0.92, matchedWords: 10, cueIndices: [3, 4, 5] },
        }}
        {...handlers}
      />,
    );
    expect(screen.getByText('Synced · jumped +12.4s')).toBeTruthy();
    expect(screen.getByText(/3 lines · confidence 92%/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Undo'));
    expect(handlers.onUndo).toHaveBeenCalled();
  });

  it('offers retry and tap-to-sync on failure', async () => {
    await render(<SyncSheet phase={{ kind: 'failed', reason: 'Too quiet' }} {...handlers} />);
    expect(screen.getByText('Too quiet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    await fireEvent.press(screen.getByText('Tap-to-sync'));
    expect(handlers.onRetry).toHaveBeenCalled();
    expect(handlers.onTapSync).toHaveBeenCalled();
  });

  it('explains when auto-sync is unavailable (Expo Go)', async () => {
    await render(<SyncSheet phase={{ kind: 'unavailable' }} {...handlers} />);
    expect(screen.getByText('Auto-sync needs the full app')).toBeTruthy();
  });
});

describe('TapSyncSheet', () => {
  const cues: Cue[] = [
    { index: 0, start: 1000, end: 2000, text: 'Hi.', italic: false },
    { index: 1, start: 3000, end: 5000, text: 'We leave at dawn tomorrow.', italic: false },
    { index: 2, start: 6000, end: 8000, text: 'Bring the maps with you.', italic: false },
  ];

  it('suggests the next recognisable line and jumps to its start when tapped', async () => {
    const onSynced = jest.fn();
    await render(<TapSyncSheet cues={cues} mediaTime={0} onSynced={onSynced} onClose={jest.fn()} />);
    expect(screen.getByText('“We leave at dawn tomorrow.”')).toBeTruthy();
    await fireEvent.press(screen.getByText('Later line'));
    expect(screen.getByText('“Bring the maps with you.”')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('I hear it now'));
    expect(onSynced).toHaveBeenCalledWith(6000);
  });
});
