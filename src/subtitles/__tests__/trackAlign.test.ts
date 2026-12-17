import { demoSrt } from '../demo';
import { parseSubtitles } from '../parse';
import {
  alignTracks,
  chooseMapping,
  IDENTITY_MAPPING,
  mapTime,
  pairedCue,
  recentPairs,
  type TrackMapping,
} from '../trackAlign';
import type { Cue } from '../types';

/** Small deterministic PRNG so failures are reproducible. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** A realistic-ish track: ~2h, lines of 1–6 s with gaps of 0.2–8 s. */
function makeTrack(seed: number, minutes = 110): Cue[] {
  const r = rng(seed);
  const out: Cue[] = [];
  let t = 20_000 + r() * 40_000;
  while (t < minutes * 60_000) {
    const dur = 1000 + r() * 5000;
    out.push({
      index: out.length,
      start: Math.round(t),
      end: Math.round(t + dur),
      text: `l${out.length}`,
      italic: false,
    });
    t += dur + 200 + r() ** 2 * 8000;
  }
  return out;
}

/** The same film timed for another release: remapped, jittered, some lines dropped/merged, some extras. */
function retime(
  track: Cue[],
  m: TrackMapping,
  seed: number,
  { jitter = 80, drop = 0.08, merge = 0.05, extra = 0.05 } = {},
): Cue[] {
  const r = rng(seed);
  const out: Cue[] = [];
  for (let i = 0; i < track.length; i++) {
    if (r() < drop) continue;
    const c = track[i];
    let end = c.end;
    if (r() < merge && i + 1 < track.length) end = track[++i].end;
    const j = () => (r() - 0.5) * 2 * jitter;
    out.push({ ...c, start: Math.round(mapTime(c.start, m) + j()), end: Math.round(mapTime(end, m) + j()) });
    if (r() < extra) {
      const s = mapTime(c.end, m) + 300;
      out.push({ ...c, start: Math.round(s), end: Math.round(s + 800), text: 'extra' });
    }
  }
  return out.sort((a, b) => a.start - b.start).map((c, i) => ({ ...c, index: i }));
}

const primary = makeTrack(1);

describe('alignTracks', () => {
  it('finds identity for the same timing', () => {
    const a = alignTracks(primary, retime(primary, IDENTITY_MAPPING, 2));
    expect(a.scale).toBe(1);
    expect(Math.abs(a.shiftMs)).toBeLessThanOrEqual(150);
    expect(a.confidence).toBeGreaterThan(0.75);
  });

  it.each([3000, -3000, 40_000, -40_000, 95_500])('recovers a constant shift of %i ms', (shift) => {
    const a = alignTracks(primary, retime(primary, { scale: 1, shiftMs: shift }, 3));
    expect(a.scale).toBe(1);
    expect(Math.abs(a.shiftMs - shift)).toBeLessThanOrEqual(150);
    expect(a.confidence).toBeGreaterThan(0.7);
  });

  it.each([
    [25 / 23.976, 0],
    [23.976 / 25, 2500],
    [24 / 23.976, -1200],
    [25 / 24, 0],
  ])('recovers a framerate scale of %f (shift %i)', (scale, shift) => {
    const a = alignTracks(primary, retime(primary, { scale, shiftMs: shift }, 4));
    expect(a.scale).toBeCloseTo(scale, 6);
    expect(Math.abs(a.shiftMs - shift)).toBeLessThanOrEqual(150);
    expect(a.confidence).toBeGreaterThan(0.7);
  });

  it('copes with heavy editing (many dropped, merged and extra lines)', () => {
    const sec = retime(primary, { scale: 1, shiftMs: -7000 }, 5, { drop: 0.25, merge: 0.15, extra: 0.2, jitter: 150 });
    const a = alignTracks(primary, sec);
    expect(Math.abs(a.shiftMs + 7000)).toBeLessThanOrEqual(150);
    expect(a.confidence).toBeGreaterThan(0.5);
  });

  it('follows offset jumps where the two releases were cut differently', () => {
    // A TV cut vs the Blu-ray: the offset changes at two ad breaks.
    const cut = (t: number) => t + 2000 + (t > 30 * 60_000 ? 2300 : 0) + (t > 70 * 60_000 ? 4100 : 0);
    const sec = retime(primary, IDENTITY_MAPPING, 7)
      .map((c) => ({ ...c, start: cut(c.start), end: cut(c.end) }))
      .sort((a, b) => a.start - b.start);
    const a = alignTracks(primary, sec);
    expect(a.confidence).toBeGreaterThan(0.7);
    const right = primary.filter((c) => Math.abs(mapTime(c.start, a) - cut(c.start)) <= 300).length;
    expect(right / primary.length).toBeGreaterThan(0.95);
    expect(a.steps?.length).toBe(3);
  });

  it('adds no steps when one offset fits the whole film', () => {
    expect(alignTracks(primary, retime(primary, { scale: 1, shiftMs: 4000 }, 8)).steps).toBeUndefined();
  });

  it('reports low confidence for unrelated tracks', () => {
    const a = alignTracks(primary, makeTrack(99));
    expect(a.confidence).toBeLessThan(0.45);
  });

  it('handles empty tracks', () => {
    expect(alignTracks([], primary)).toEqual({ scale: 1, shiftMs: 0, confidence: 0 });
    expect(alignTracks(primary, [])).toEqual({ scale: 1, shiftMs: 0, confidence: 0 });
  });
});

describe('chooseMapping', () => {
  it('keeps the found mapping when confident', () => {
    const m = chooseMapping(primary, retime(primary, { scale: 1, shiftMs: 12_000 }, 6));
    expect(m.confident).toBe(true);
    expect(Math.abs(m.shiftMs - 12_000)).toBeLessThanOrEqual(150);
  });

  it('falls back to no change when unsure', () => {
    expect(chooseMapping(primary, makeTrack(42))).toEqual({ scale: 1, shiftMs: 0, steps: [], confident: false });
  });
});

const c = (index: number, start: number, end: number): Cue => ({ index, start, end, text: `s${index}`, italic: false });

describe('pairedCue', () => {
  const sec = [c(0, 1000, 2000), c(1, 2100, 4000), c(2, 4200, 6000), c(3, 9000, 10_000)];

  it('picks the cue with the most overlap', () => {
    expect(pairedCue(c(9, 1500, 3800), sec, IDENTITY_MAPPING)?.index).toBe(1);
    expect(pairedCue(c(9, 3500, 6000), sec, IDENTITY_MAPPING)?.index).toBe(2);
  });

  it('applies the mapping', () => {
    expect(pairedCue(c(9, 0, 1000), sec, { scale: 1, shiftMs: 9000 })?.index).toBe(3);
  });

  it('joins a translation that is split over two lines', () => {
    const split = [c(0, 1000, 2500), c(1, 2600, 4000), c(2, 4200, 6000)];
    const got = pairedCue(c(9, 1000, 4000), split, IDENTITY_MAPPING);
    expect(got?.text).toBe('s0\ns1');
    expect([got?.start, got?.end]).toEqual([1000, 4000]);
  });

  it('applies steps by time', () => {
    const m = { scale: 1, shiftMs: 1000, steps: [{ at: 0, deltaMs: -500 }, { at: 5000, deltaMs: 0 }, { at: 9000, deltaMs: 2000 }] };
    expect(mapTime(100, m)).toBe(600);
    expect(mapTime(6000, m)).toBe(7000);
    expect(mapTime(10_000, m)).toBe(13_000);
    expect(mapTime(-50, m)).toBe(450);
  });

  it('returns undefined when nothing overlaps', () => {
    expect(pairedCue(c(9, 6500, 8500), sec, IDENTITY_MAPPING)).toBeUndefined();
    expect(pairedCue(c(9, 0, 500), sec, IDENTITY_MAPPING)).toBeUndefined();
  });
});

describe('recentPairs', () => {
  const pri = [c(0, 1000, 2000), c(1, 3000, 4000), c(2, 5000, 6000)];
  const sec = [c(0, 1100, 2100), c(1, 3100, 3900), c(2, 5050, 6100)];

  it('lists lines up to t with their translations, newest last', () => {
    const pairs = recentPairs(pri, sec, IDENTITY_MAPPING, 3500, 20);
    expect(pairs.map((p) => [p.primary.index, p.secondary?.index])).toEqual([
      [0, 0],
      [1, 1],
    ]);
  });

  it('limits the count and works without a translation track', () => {
    const pairs = recentPairs(pri, null, IDENTITY_MAPPING, 99_000, 2);
    expect(pairs.map((p) => p.primary.index)).toEqual([1, 2]);
    expect(pairs[0].secondary).toBeUndefined();
    expect(recentPairs(pri, sec, IDENTITY_MAPPING, 0)).toEqual([]);
  });
});

describe('built-in demo pair', () => {
  it('lines up exactly and confidently', () => {
    expect(chooseMapping(parseSubtitles(demoSrt('de')), parseSubtitles(demoSrt('ja')))).toEqual({
      scale: 1,
      shiftMs: 0,
      steps: [],
      confident: true,
    });
  });
});
