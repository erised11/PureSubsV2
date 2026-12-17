import { fireEvent, render, screen } from '@testing-library/react-native';
import { useLibraryStore, type LibraryItem } from '../../store/libraryStore';
import { usePhrasesStore } from '../../store/phrasesStore';
import { DEFAULT_PREFS, usePrefsStore } from '../../store/prefsStore';
import { DEFAULT_STYLE, DEFAULT_TRANSLATION_STYLE } from '../../store/styleStore';
import type { TrackDisplay } from '../../subtitles/display';
import { IDENTITY_MAPPING } from '../../subtitles/trackAlign';
import type { Cue } from '../../subtitles/types';
import { setTranslator, unavailableTranslator } from '../../translate/translator';
import { DualSubtitle } from '../DualSubtitle';
import { HistorySheet } from '../HistorySheet';
import { LockButton } from '../LockButton';
import { SubtitleText } from '../SubtitleText';
import { TimingButtons } from '../TimingButtons';
import { TranslationPanel } from '../TranslationPanel';
import { WordSheet } from '../WordSheet';

// The API client pulls in auth and billing native modules; the panel only needs the error class.
jest.mock('../../api/backend', () => ({
  ApiError: class ApiError extends Error {},
  searchSubtitles: jest.fn(),
  downloadSubtitle: jest.fn(),
}));

// Haptics have no native side in Jest.
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success' },
}));

const flat = (style: unknown) => Object.assign({}, ...[style].flat(Infinity).filter(Boolean));
const cue = (index: number, start: number, end: number, text: string): Cue => ({
  index,
  start,
  end,
  text,
  italic: false,
});
const show = (lines: string[]): TrackDisplay => ({ lines, italic: false, cue: null });

const item: LibraryItem = {
  id: 'movie-1',
  title: 'La película',
  release: 'r',
  language: 'es',
  fileUri: 'file:///a.srt',
  durationMs: 100_000,
  positionMs: 0,
  offsetMs: 0,
  addedAt: 0,
  updatedAt: 0,
  secondary: { language: 'en', release: 'r-en', fileUri: 'file:///b.srt', scale: 1, shiftMs: 0, confident: true },
};

describe('DualSubtitle', () => {
  const base = {
    main: show(['¿Dónde estabas?']),
    translation: show(['Where were you?']),
    style: { ...DEFAULT_STYLE, size: 30, bold: true },
    translationStyle: DEFAULT_TRANSLATION_STYLE,
    hidden: false,
    revealed: false,
    onReveal: jest.fn(),
  };

  it('shows both lines, the translation smaller, calmer and not bold', async () => {
    await render(<DualSubtitle {...base} />);
    const main = flat(screen.getByText('¿Dónde estabas?').props.style);
    const tr = flat(screen.getByText('Where were you?').props.style);
    expect(main.fontSize).toBe(30);
    expect(tr.fontSize).toBe(21);
    expect(tr.color).toBe(DEFAULT_TRANSLATION_STYLE.color);
    expect(tr.fontFamily).not.toBe(main.fontFamily);
  });

  it('puts the translation above when asked', async () => {
    await render(<DualSubtitle {...base} translationStyle={{ ...DEFAULT_TRANSLATION_STYLE, position: 'above' }} />);
    const texts = screen.getAllByText(/./).map((t) => t.props.children);
    expect(texts.indexOf('Where were you?')).toBeLessThan(texts.indexOf('¿Dónde estabas?'));
  });

  it('hides the translation behind a tap-to-reveal button', async () => {
    const onReveal = jest.fn();
    await render(<DualSubtitle {...base} hidden onReveal={onReveal} />);
    expect(screen.queryByText('Where were you?')).toBeNull();
    await fireEvent.press(screen.getByText(/Tap to show translation/));
    expect(onReveal).toHaveBeenCalled();
  });

  it('shows a revealed line while hidden, and offers nothing in a gap', async () => {
    const { rerender } = await render(<DualSubtitle {...base} hidden revealed />);
    expect(screen.getByText('Where were you?')).toBeTruthy();
    await rerender(<DualSubtitle {...base} hidden main={show([])} />);
    expect(screen.queryByText(/Tap to show translation/)).toBeNull();
  });

  it('renders only the main line without a translation track', async () => {
    await render(<DualSubtitle {...base} translation={null} />);
    expect(screen.getByText('¿Dónde estabas?')).toBeTruthy();
    expect(screen.queryByTestId('translation-text')).toBeNull();
  });
});

describe('SubtitleText word taps', () => {
  it('makes each word tappable and passes it on', async () => {
    const onWordPress = jest.fn();
    await render(<SubtitleText lines={['¡Hola, señor!']} style={DEFAULT_STYLE} onWordPress={onWordPress} />);
    await fireEvent.press(screen.getByText('señor'));
    expect(onWordPress).toHaveBeenCalledWith('señor');
    // Punctuation isn't a button.
    expect(screen.getAllByRole('button').map((b) => b.props.children)).toEqual(['Hola', 'señor']);
  });
});

describe('HistorySheet', () => {
  const cues = [cue(0, 1000, 2000, 'Hola.'), cue(1, 3000, 4000, '¿Qué tal?'), cue(2, 9000, 9500, 'Adiós.')];
  const tr = [cue(0, 1000, 2000, 'Hello.'), cue(1, 3000, 4000, 'How are you?')];
  beforeEach(() => usePhrasesStore.setState({ phrases: [] }));

  it('lists the lines up to now with their translations, and saves one', async () => {
    await render(
      <HistorySheet
        visible
        onClose={() => {}}
        item={item}
        cues={cues}
        translationCues={tr}
        mapping={IDENTITY_MAPPING}
        time={5000}
      />,
    );
    expect(screen.getByText('Hola.')).toBeTruthy();
    expect(screen.getByText('How are you?')).toBeTruthy();
    expect(screen.queryByText('Adiós.')).toBeNull();

    await fireEvent.press(screen.getAllByLabelText('Save to phrases')[0]);
    expect(usePhrasesStore.getState().phrases).toHaveLength(1);
    expect(usePhrasesStore.getState().phrases[0]).toMatchObject({ libraryId: 'movie-1', translationLanguage: 'en' });
    // Pressing again un-saves it.
    await fireEvent.press(screen.getByLabelText('Remove from phrases'));
    expect(usePhrasesStore.getState().phrases).toHaveLength(0);
  });
});

describe('WordSheet', () => {
  const line = cue(4, 61_000, 63_000, 'Estabas allí anoche.');
  beforeEach(() => {
    usePhrasesStore.setState({ phrases: [] });
    usePrefsStore.setState({ ...DEFAULT_PREFS, learningLanguage: 'es', nativeLanguage: 'en' });
  });
  afterEach(() => setTranslator(unavailableTranslator));

  it('explains that translation needs the full app, and still saves the word', async () => {
    await render(<WordSheet word="anoche" item={item} cue={line} onClose={() => {}} />);
    expect(screen.getByText(/needs the full PureSubs app/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Save word'));
    expect(usePhrasesStore.getState().phrases[0]).toMatchObject({ word: 'anoche', text: 'Estabas allí anoche.' });
    expect(screen.getByText('Word saved')).toBeTruthy();
  });

  it('shows the translation when the build can translate, and saves it with the word', async () => {
    const translate = jest.fn(async () => 'last night');
    setTranslator({ isAvailable: () => true, translate });
    await render(<WordSheet word="anoche" item={item} cue={line} onClose={() => {}} />);
    expect(await screen.findByText('last night')).toBeTruthy();
    expect(translate).toHaveBeenCalledWith('anoche', 'es', 'en');
    await fireEvent.press(screen.getByText('Save word'));
    expect(usePhrasesStore.getState().phrases[0]).toMatchObject({ word: 'anoche', wordTranslation: 'last night' });
  });
});

describe('TranslationPanel', () => {
  const stored = () => useLibraryStore.getState().items['movie-1'];
  beforeEach(() => {
    useLibraryStore.setState({
      items: { 'movie-1': { ...item, secondary: { ...item.secondary!, confident: false } } },
    });
  });

  it('nudges only the translation timing and marks it as checked', async () => {
    await render(<TranslationPanel item={stored()} mainCues={[]} translationCues={[]} onClose={() => {}} />);
    expect(screen.getByText(/couldn’t match the two files’ timing/)).toBeTruthy();
    // Default step is 0.5 s; a late translation is shown sooner (positive shift).
    await fireEvent.press(screen.getByLabelText('Translation came last'));
    await fireEvent.press(screen.getByLabelText('Each tap moves 0.1 seconds'));
    await fireEvent.press(screen.getByLabelText('Translation came first'));
    expect(stored().secondary).toMatchObject({ shiftMs: 400, confident: true });
    expect(stored().offsetMs).toBe(0);
  });

  it('hides the translation for this title', async () => {
    await render(<TranslationPanel item={stored()} mainCues={[]} translationCues={[]} onClose={() => {}} />);
    await fireEvent(screen.getByLabelText('Show translation'), 'valueChange', false);
    expect(stored().hideSecondary).toBe(true);
  });

  it('offers to add the user’s language when there is no translation', async () => {
    usePrefsStore.setState({ ...DEFAULT_PREFS, nativeLanguage: 'en' });
    await render(
      <TranslationPanel
        item={{ ...item, secondary: undefined }}
        mainCues={[]}
        translationCues={null}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText('Add English')).toBeTruthy();
    expect(screen.getByText(/doesn’t use another free title/)).toBeTruthy();
  });
});

describe('TimingButtons', () => {
  it('says what the user noticed and moves the timing the right way', async () => {
    const onNudge = jest.fn();
    await render(
      <TimingButtons
        choices={[
          { label: 'Heard the audio first', icon: 'ear-outline', direction: 1 },
          { label: 'Saw the subtitle first', icon: 'eye-outline', direction: -1 },
        ]}
        onNudge={onNudge}
      />,
    );
    await fireEvent.press(screen.getByText('Heard the audio first'));
    await fireEvent.press(screen.getByLabelText('Each tap moves 2 seconds'));
    await fireEvent.press(screen.getByText('Saw the subtitle first'));
    expect(onNudge.mock.calls).toEqual([[500], [-2000]]);
  });
});

describe('LockButton', () => {
  const setup = async (locked: boolean, clock = { t: 10_000 }) => {
    const handlers = { onLock: jest.fn(), onUnlock: jest.fn(), onLockedTap: jest.fn() };
    const utils = await render(<LockButton locked={locked} bottom={0} now={() => clock.t} {...handlers} />);
    return { ...handlers, ...utils, clock };
  };

  it('locks on tap', async () => {
    const h = await setup(false);
    await fireEvent.press(screen.getByLabelText('Lock screen'));
    expect(h.onLock).toHaveBeenCalledTimes(1);
  });

  it('unlocks on hold, and the finger lifting afterwards does not lock again', async () => {
    const h = await setup(true);
    await fireEvent(screen.getByLabelText('Unlock screen'), 'longPress');
    expect(h.onUnlock).toHaveBeenCalledTimes(1);
    // The parent re-renders unlocked while the finger is still down…
    await h.rerender(<LockButton locked={false} bottom={0} now={() => h.clock.t} {...h} />);
    // …then the release arrives as a press.
    h.clock.t += 120;
    await fireEvent.press(screen.getByLabelText('Lock screen'));
    expect(h.onLock).not.toHaveBeenCalled();
    // A real tap a moment later still locks.
    h.clock.t += 2000;
    await fireEvent.press(screen.getByLabelText('Lock screen'));
    expect(h.onLock).toHaveBeenCalledTimes(1);
  });

  it('reminds how to unlock on a tap while locked, and ignores holds while unlocked', async () => {
    const h = await setup(true);
    await fireEvent.press(screen.getByLabelText('Unlock screen'));
    expect(h.onLockedTap).toHaveBeenCalled();
    expect(screen.getByText('Hold to unlock')).toBeTruthy();
    const u = await setup(false);
    await fireEvent(screen.getAllByLabelText('Lock screen')[0], 'longPress');
    expect(u.onUnlock).not.toHaveBeenCalled();
  });
});
