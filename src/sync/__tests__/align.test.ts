import type { Cue } from '../../subtitles/types';
import { alignTranscript, lcsPairs, type TranscriptSegment } from '../align';
import { isContentWord, normalizeText, tokenize } from '../normalize';

/** Deterministic PRNG (mulberry32) so tests are stable. */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CONTENT = (
  'river window captain signal engine garden silver letter morning winter harbor station ' +
  'doctor mirror forest island bridge market castle desert village thunder lantern rocket ' +
  'secret promise danger stranger journey shadow golden broken frozen hidden ancient quiet ' +
  'father mother brother sister friend enemy soldier pilot farmer singer dancer teacher ' +
  'remember follow believe destroy protect discover escape return listen wonder whisper ' +
  'midnight tomorrow yesterday mountain ocean planet kingdom machine message weapon treasure ' +
  'storm valley tower ticket camera pocket coffee dinner sugar paper money engine wolves ' +
  'horses dragons angels ghosts robots pirates wizards spiders giants heroes legends'
).split(/\s+/);
const FUNCTION = 'the a to and of in we you it is was they that this will not on with'.split(' ');

function makeMovie(seed: number, cueCount = 1800): Cue[] {
  const r = rng(seed);
  const cues: Cue[] = [];
  let t = 2000;
  for (let i = 0; i < cueCount; i++) {
    const len = 4 + Math.floor(r() * 7);
    const words: string[] = [];
    for (let w = 0; w < len; w++) {
      words.push(r() < 0.55 ? CONTENT[Math.floor(r() * CONTENT.length)] : FUNCTION[Math.floor(r() * FUNCTION.length)]);
    }
    const dur = 1200 + len * 280;
    cues.push({ index: i, start: t, end: t + dur, text: words.join(' '), italic: false });
    t += dur + 300 + Math.floor(r() * 2500);
  }
  return cues;
}

interface Noise {
  drop?: number;
  substitute?: number;
  jitterMs?: number;
}

/** Simulate what Whisper would hear in a recording that started at media time `recStart`. */
function simulate(cues: Cue[], recStart: number, seed: number, noise: Noise = {}, durMs = 12_000): TranscriptSegment[] {
  const r = rng(seed);
  const segs: TranscriptSegment[] = [];
  for (const c of cues) {
    if (c.end <= recStart || c.start >= recStart + durMs) continue;
    let words = c.text.split(' ');
    // Recording caught only part of this line: keep the proportional slice we "heard".
    const dur = c.end - c.start;
    const from = Math.max(0, Math.floor(((recStart - c.start) / dur) * words.length));
    const to = Math.min(words.length, Math.ceil(((recStart + durMs - c.start) / dur) * words.length));
    const segStart = c.start + (from / words.length) * dur - recStart;
    const segEnd = c.start + (to / words.length) * dur - recStart;
    words = words.slice(from, to);
    words = words.filter(() => r() >= (noise.drop ?? 0)).map((w) => (r() < (noise.substitute ?? 0) ? 'mumble' : w));
    const j = () => (r() * 2 - 1) * (noise.jitterMs ?? 0);
    if (words.length) segs.push({ text: words.join(' '), start: segStart + j(), end: segEnd + j() });
  }
  return segs;
}

describe('normalize', () => {
  it('strips sound tags, speaker labels, punctuation and apostrophes', () => {
    expect(normalizeText("[MUSIC] JOHN: Don't go—it's (sighs) dangerous! ♪ la la ♪")).toBe('dont go its dangerous');
  });
  it('tokenize and content words', () => {
    expect(tokenize('The river, flows!')).toEqual(['the', 'river', 'flows']);
    expect(isContentWord('river')).toBe(true);
    expect(isContentWord('the')).toBe(false);
  });
});

describe('lcsPairs', () => {
  it('finds the longest common subsequence pairs', () => {
    expect(lcsPairs(['a', 'b', 'c', 'd'], ['x', 'a', 'c', 'd'])).toEqual([
      [0, 1],
      [2, 2],
      [3, 3],
    ]);
  });
});

describe('alignTranscript', () => {
  const cues = makeMovie(42);
  const movieEnd = cues[cues.length - 1].end;

  const cases: [string, number][] = [
    ['near the start', 30_000],
    ['37 seconds in', 37_000],
    ['mid-film', Math.round(movieEnd * 0.47)],
    ['late in the film', movieEnd - 120_000],
  ];

  it.each(cases)('locates a clean recording %s within 500 ms', (_label, recStart) => {
    const res = alignTranscript(cues, simulate(cues, recStart, 1));
    expect(res).not.toBeNull();
    expect(Math.abs(res!.mediaAtRecordingStart - recStart)).toBeLessThan(500);
    expect(res!.confidence).toBeGreaterThan(0.7);
  });

  it('tolerates dropped words, misheard words and timestamp jitter, and is never confidently wrong', () => {
    let synced = 0;
    for (let k = 0; k < 20; k++) {
      const recStart = 60_000 + k * 311_000;
      const segs = simulate(cues, recStart, 100 + k, { drop: 0.2, substitute: 0.15, jitterMs: 300 });
      const res = alignTranscript(cues, segs);
      // Too little usable speech is fine to reject ("try again"), but an accepted answer must be right.
      if (!res) continue;
      synced++;
      expect(Math.abs(res.mediaAtRecordingStart - recStart)).toBeLessThan(800);
    }
    expect(synced).toBeGreaterThanOrEqual(17);
  });

  it('ignores non-dialogue noise segments mixed in', () => {
    const recStart = 1_000_000;
    const segs = [
      { text: '[music playing]', start: 0, end: 2000 },
      { text: 'uh yeah okay', start: 2000, end: 2500 },
      ...simulate(cues, recStart, 7),
    ];
    const res = alignTranscript(cues, segs);
    expect(Math.abs(res!.mediaAtRecordingStart - recStart)).toBeLessThan(500);
  });

  it('rejects audio that does not match the subtitles', () => {
    const segs = [
      { text: 'completely unrelated words about spreadsheets and quarterly budgets', start: 0, end: 4000 },
      { text: 'nothing here appears in this particular film whatsoever', start: 5000, end: 9000 },
    ];
    expect(alignTranscript(cues, segs)).toBeNull();
  });

  it('rejects when only short ambiguous phrases are heard', () => {
    const rep: Cue[] = Array.from({ length: 50 }, (_, i) => ({
      index: i,
      start: i * 10_000,
      end: i * 10_000 + 1500,
      text: i % 2 ? 'What?' : 'No, no, no.',
      italic: false,
    }));
    expect(alignTranscript(rep, [{ text: 'what', start: 0, end: 500 }])).toBeNull();
  });

  it('uses the hint to choose between identical repeated lines', () => {
    const base = makeMovie(7, 400);
    // Same distinctive line appears twice, ~10 minutes apart.
    const line = 'captain the dragons will return before the midnight storm';
    const a = base[50];
    const b = base[300];
    a.text = line;
    b.text = line;
    const segs = [{ text: line, start: 1000, end: a.end - a.start + 1000 }];
    const nearB = alignTranscript(base, segs, { hintMediaTime: b.start, minConfidence: 0.3 });
    expect(Math.abs(nearB!.mediaAtRecordingStart - (b.start - 1000))).toBeLessThan(500);
    const nearA = alignTranscript(base, segs, { hintMediaTime: a.start, minConfidence: 0.3 });
    expect(Math.abs(nearA!.mediaAtRecordingStart - (a.start - 1000))).toBeLessThan(500);
  });

  it('returns the matched cue indices', () => {
    const recStart = 500_000;
    const res = alignTranscript(cues, simulate(cues, recStart, 3));
    const heard = cues.filter((c) => c.end > recStart && c.start < recStart + 12_000).map((c) => c.index);
    expect(res!.cueIndices.every((i) => heard.includes(i))).toBe(true);
  });

  it('runs fast enough for a full-length film', () => {
    const t0 = Date.now();
    alignTranscript(cues, simulate(cues, 2_000_000, 9));
    expect(Date.now() - t0).toBeLessThan(500);
  });
});
