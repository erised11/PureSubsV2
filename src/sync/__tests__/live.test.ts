import { pinchSize } from '../../components/usePinchToResize';
import { STYLE_LIMITS } from '../../store/styleStore';
import { alignTranscript } from '../align';
import { isContentWord, tokenize } from '../normalize';
import { joinInt16, resampleInt16, rmsLevel, toMonoInt16, whisperLanguage, withTimeout } from '../pcm';
import { correctionFor, MAX_CORRECTION_MS, MIN_CORRECTION_MS } from '../useKeepInSync';

describe('pcm', () => {
  it('joins int16 buffers in order', () => {
    const a = new Int16Array([1, 2]).buffer;
    const b = new Int16Array([3]).buffer;
    expect([...joinInt16([a, b])]).toEqual([1, 2, 3]);
  });

  it('resamples 48 kHz to 16 kHz', () => {
    const x = Int16Array.from({ length: 48_000 }, (_, i) => (i % 3) * 100);
    const y = resampleInt16(x, 48_000, 16_000);
    expect(y.length).toBe(16_000);
    expect(y[0]).toBe(0);
    expect(resampleInt16(x, 16_000, 16_000)).toBe(x);
  });

  it('mixes interleaved stereo down to mono', () => {
    const stereo = new Int16Array([100, 300, -200, 0, 7, 7]).buffer;
    expect([...new Int16Array(toMonoInt16(stereo, 2))]).toEqual([200, -100, 7]);
    expect(toMonoInt16(stereo, 1)).toBe(stereo);
  });

  it('measures loudness', () => {
    expect(rmsLevel(new Int16Array(100))).toBe(0);
    expect(rmsLevel(new Int16Array([16384, -16384]))).toBeCloseTo(0.5);
  });

  it('times out slow work with a clear message', async () => {
    const stop = jest.fn();
    await expect(withTimeout(new Promise(() => {}), 10, 'too slow', stop)).rejects.toThrow('too slow');
    expect(stop).toHaveBeenCalled();
    await expect(withTimeout(Promise.resolve(5), 1000, 'x')).resolves.toBe(5);
  });

  it('maps subtitle language codes to Whisper ones', () => {
    expect(whisperLanguage('de')).toBe('de');
    expect(whisperLanguage('pt-br')).toBe('pt');
    expect(whisperLanguage('zh-cn')).toBe('zh');
    expect(whisperLanguage('')).toBe('auto');
    expect(whisperLanguage(undefined)).toBe('auto');
  });
});

describe('normalize in other languages', () => {
  it('keeps letters outside a–z and folds accents', () => {
    expect(tokenize('Ich war so dicht dran! Außeneinsatz, Schnürsenkel.')).toEqual([
      'ich', 'war', 'so', 'dicht', 'dran', 'ausseneinsatz', 'schnursenkel',
    ]);
    expect(tokenize('¿Qué pasó, señor?')).toEqual(['que', 'paso', 'senor']);
    expect(tokenize('Привет, мир')).toEqual(['привет', 'мир']);
  });

  it('treats common German and Spanish words as stopwords', () => {
    expect(isContentWord('und')).toBe(false);
    expect(isContentWord('pero')).toBe(false);
    expect(isContentWord('schnursenkel')).toBe(true);
  });

  it('matches German speech to German subtitles', () => {
    const lines = [
      'Wir müssen den Hund heute noch ausführen.',
      'Der Nachbar fährt viel zu schnell durch unsere Straße.',
      'Ich habe morgen einen Termin bei Doktor Bigfoot.',
      'Schnürsenkel gebunden, Spiegel eingestellt.',
      'Das ist nicht die Claire, die ich kenne.',
      'Geh sofort wieder raus und rede mit ihm.',
    ];
    const cues = lines.map((text, i) => ({ index: i, start: 600_000 + i * 4000, end: 603_000 + i * 4000, text, italic: false }));
    // Whisper heard lines 2–4, recording started 1 s before line 2 (media 607 s).
    const segments = [
      { text: 'Der Nachbar fährt viel zu schnell durch unsere Strasse', start: 1000, end: 4000 },
      { text: 'Ich habe morgen einen Termin bei Doktor Bigfoot', start: 5000, end: 8000 },
      { text: 'Schnürsenkel gebunden Spiegel eingestellt', start: 9000, end: 12000 },
    ];
    const r = alignTranscript(cues, segments);
    expect(r).not.toBeNull();
    expect(Math.abs(r!.mediaAtRecordingStart - 603_000)).toBeLessThan(800);
  });
});

describe('keep in sync', () => {
  it('ignores tiny and implausible corrections', () => {
    expect(correctionFor(10_000, 10_000 + MIN_CORRECTION_MS - 1)).toBeNull();
    expect(correctionFor(10_000 + MAX_CORRECTION_MS + 1, 10_000)).toBeNull();
    expect(correctionFor(12_000, 10_000)).toBe(2000);
    expect(correctionFor(8_000, 10_000)).toBe(-2000);
  });
});

describe('pinch to resize', () => {
  it('scales with the finger distance and stays within limits', () => {
    expect(pinchSize(28, 100, 150)).toBe(42);
    expect(pinchSize(28, 100, 50)).toBe(STYLE_LIMITS.size.min);
    expect(pinchSize(28, 100, 1000)).toBe(STYLE_LIMITS.size.max);
    expect(pinchSize(28, 0, 100)).toBe(28);
  });
});
