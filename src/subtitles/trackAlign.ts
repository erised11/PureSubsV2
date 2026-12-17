import { lastStartedIndex } from './cueIndex';
import type { Cue } from './types';

/**
 * Maps primary-track time to secondary-track time: `secondary = primary × scale + shift (+ step)`.
 * Two subtitle files for the same film often come from different releases, so they can be offset
 * (different intro, studio logo), stretched (23.976 vs 25 fps), and cut differently (a TV version
 * with ad breaks vs the Blu-ray), which makes the offset jump at each cut: that's what `steps` hold.
 */
export interface TrackMapping {
  scale: number;
  shiftMs: number;
  /**
   * Extra shift by part of the film, sorted by `at` (primary ms). A step applies from its `at` on;
   * before the first step, the first step's delta applies. Kept relative to `shiftMs` so nudging the
   * whole translation (which changes `shiftMs`) keeps the steps.
   */
  steps?: ShiftStep[];
}

export interface ShiftStep {
  at: number;
  deltaMs: number;
}

export interface TrackAlignment extends TrackMapping {
  /** Share of cues that line up under the mapping, 0..1. */
  confidence: number;
}

export const IDENTITY_MAPPING: TrackMapping = { scale: 1, shiftMs: 0 };

/** Common framerate conversions. 1 first so it wins ties. */
export const CANDIDATE_SCALES = [1, 25 / 23.976, 23.976 / 25, 24 / 23.976, 23.976 / 24, 25 / 24, 24 / 25];

/** Bump when the aligner gets better, so older saved mappings are worked out again. */
export const ALIGN_VERSION = 2;

/** Below this the tracks probably don't belong together (or are re-timed by hand). */
export const MIN_TRACK_CONFIDENCE = 0.45;

const BIN_MS = 100;
const SEARCH_WINDOW_MS = 180_000;
const MATCH_TOLERANCE_MS = 300;
/** A different scale must beat 1 by this much: framerate changes are less common than plain shifts. */
const SCALE_MARGIN = 0.05;
/** How many candidate offsets the piecewise search considers. */
const MAX_SHIFTS = 10;
/**
 * Other offsets must be this close to the strongest one. Release cuts (ad breaks, recaps, logos)
 * move the offset by seconds; a far-off peak is just two unrelated lines lining up by chance.
 */
const MAX_STEP_MS = 30_000;
/**
 * Cost of switching offset between two lines, in "matched cue edges". Each line scores up to 2 (its
 * start and its end line up), so a switch needs a few lines of better evidence before it's taken.
 */
const SWITCH_PENALTY = 6;

export function stepDelta(steps: ShiftStep[] | undefined, t: number): number {
  if (!steps?.length) return 0;
  let d = steps[0].deltaMs;
  for (const st of steps) {
    if (st.at > t) break;
    d = st.deltaMs;
  }
  return d;
}

export function mapTime(t: number, m: TrackMapping): number {
  return t * m.scale + m.shiftMs + stepDelta(m.steps, t);
}

/** Distance from `x` to the nearest value in sorted `xs`. */
function nearestDist(xs: number[], x: number): number {
  let lo = 0;
  let hi = xs.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return Math.min(lo < xs.length ? xs[lo] - x : Infinity, lo > 0 ? x - xs[lo - 1] : Infinity);
}

/**
 * Likely shifts for one scale: every nearby (primary, secondary) start pair votes for
 * `secondary.start − primary.start × scale`. A true shift collects one vote per shared line; wrong
 * pairs spread out evenly. Returns the strongest few peaks, best first, each refined with the median
 * of its votes.
 */
function shiftPeaks(primary: Cue[], secStarts: number[], scale: number, max: number): number[] {
  const bins = new Map<number, number[]>();
  let lo = 0;
  for (const p of primary) {
    const at = p.start * scale;
    while (lo < secStarts.length && secStarts[lo] < at - SEARCH_WINDOW_MS) lo++;
    for (let j = lo; j < secStarts.length && secStarts[j] <= at + SEARCH_WINDOW_MS; j++) {
      const d = secStarts[j] - at;
      const b = Math.round(d / BIN_MS);
      let list = bins.get(b);
      if (!list) bins.set(b, (list = []));
      list.push(d);
    }
  }
  // Count neighbours too, so jittered timings that straddle a bin edge still add up.
  const count = (b: number) => (bins.get(b - 1)?.length ?? 0) + bins.get(b)!.length + (bins.get(b + 1)?.length ?? 0);
  const ranked = [...bins.keys()].map((b) => ({ b, n: count(b) }));
  // Most votes first; on a tie, the smaller shift.
  ranked.sort((x, y) => y.n - x.n || Math.abs(x.b) - Math.abs(y.b));
  const picked: number[] = [];
  for (const { b } of ranked) {
    if (picked.length >= max) break;
    if (picked.length && Math.abs(b - picked[0]) * BIN_MS > MAX_STEP_MS) continue;
    if (picked.some((q) => Math.abs(q - b) < 3)) continue;
    picked.push(b);
  }
  return picked.map((b) => {
    const votes = [...(bins.get(b - 1) ?? []), ...(bins.get(b) ?? []), ...(bins.get(b + 1) ?? [])].sort(
      (x, y) => x - y,
    );
    return Math.round(votes[votes.length >> 1]);
  });
}

/**
 * Pick one of `shifts` for every primary line so that as many line starts and ends as possible land
 * on the secondary track's, paying `SWITCH_PENALTY` each time the shift changes (Viterbi). The result
 * is piecewise constant: one shift per stretch between cuts.
 */
function piecewiseShifts(primary: Cue[], secStarts: number[], secEnds: number[], scale: number, shifts: number[]) {
  const n = primary.length;
  const k = shifts.length;
  const score = (i: number, s: number) => {
    const p = primary[i];
    const d = shifts[s];
    return (
      (nearestDist(secStarts, p.start * scale + d) <= MATCH_TOLERANCE_MS ? 1 : 0) +
      (nearestDist(secEnds, p.end * scale + d) <= MATCH_TOLERANCE_MS ? 1 : 0)
    );
  };
  const back = new Uint8Array(n * k);
  let prev = new Float64Array(k);
  let cur = new Float64Array(k);
  for (let i = 0; i < n; i++) {
    let bestPrev = 0;
    for (let s = 1; s < k; s++) if (prev[s] < prev[bestPrev]) bestPrev = s;
    for (let s = 0; s < k; s++) {
      let from = s;
      let c = prev[s];
      if (i > 0 && prev[bestPrev] + SWITCH_PENALTY < c) {
        from = bestPrev;
        c = prev[bestPrev] + SWITCH_PENALTY;
      }
      cur[s] = c + 2 - score(i, s);
      back[i * k + s] = from;
    }
    [prev, cur] = [cur, prev];
  }
  const path = new Array<number>(n);
  let s = 0;
  for (let j = 1; j < k; j++) if (prev[j] < prev[s]) s = j;
  for (let i = n - 1; i >= 0; i--) {
    path[i] = s;
    s = back[i * k + s];
  }
  return path;
}

/** Turn a per-line choice of shift into a mapping: the most used shift as the base, the rest as steps. */
function toMapping(primary: Cue[], scale: number, shifts: number[], path: number[]): TrackMapping {
  const uses = new Map<number, number>();
  for (const s of path) uses.set(s, (uses.get(s) ?? 0) + 1);
  const base = shifts[[...uses.entries()].sort((a, b) => b[1] - a[1])[0][0]];
  const steps: ShiftStep[] = [];
  for (let i = 0; i < path.length; i++) {
    if (i > 0 && path[i] === path[i - 1]) continue;
    // A cut sits somewhere between the two lines: switch halfway through the gap.
    const at = i === 0 ? 0 : Math.round((primary[i - 1].end + primary[i].start) / 2);
    steps.push({ at, deltaMs: shifts[path[i]] - base });
  }
  return steps.length > 1 ? { scale, shiftMs: base, steps } : { scale, shiftMs: base };
}

/** Share of the shorter track whose cue starts land within tolerance of a cue in the other track. */
export function matchRatio(primary: Cue[], secondary: Cue[], m: TrackMapping): number {
  if (!primary.length || !secondary.length) return 0;
  const starts = secondary.map((c) => c.start);
  let matched = 0;
  for (const p of primary) {
    if (nearestDist(starts, mapTime(p.start, m)) <= MATCH_TOLERANCE_MS) matched++;
  }
  return matched / Math.min(primary.length, secondary.length);
}

/**
 * Find how to map `primary` times onto `secondary`. Uses timing patterns only (gaps and line
 * starts/ends), so it works for any pair of languages. Both lists must be sorted by start.
 */
export function alignTracks(primary: Cue[], secondary: Cue[]): TrackAlignment {
  if (!primary.length || !secondary.length) return { ...IDENTITY_MAPPING, confidence: 0 };
  const secStarts = secondary.map((c) => c.start);
  const secEnds = secondary.map((c) => c.end).sort((a, b) => a - b);
  let best: TrackAlignment = { ...IDENTITY_MAPPING, confidence: matchRatio(primary, secondary, IDENTITY_MAPPING) };
  let bestIsIdentityScale = true;
  for (const scale of CANDIDATE_SCALES) {
    const shifts = shiftPeaks(primary, secStarts, scale, MAX_SHIFTS);
    if (!shifts.length) continue;
    const m = toMapping(primary, scale, shifts, piecewiseShifts(primary, secStarts, secEnds, scale, shifts));
    const confidence = matchRatio(primary, secondary, m);
    const margin = scale !== 1 && bestIsIdentityScale ? SCALE_MARGIN : 0;
    if (confidence > best.confidence + margin) {
      best = { ...m, confidence };
      bestIsIdentityScale = scale === 1;
    }
  }
  return best;
}

/**
 * Alignment to store: the found mapping when it's convincing, otherwise "no change" so a bad guess
 * never makes things worse. `confident` tells the UI whether to suggest manual nudging. `steps` is
 * always set (possibly empty) so it replaces any steps from an earlier alignment.
 */
export function chooseMapping(
  primary: Cue[],
  secondary: Cue[],
): TrackMapping & { steps: ShiftStep[]; confident: boolean } {
  const a = alignTracks(primary, secondary);
  if (a.confidence < MIN_TRACK_CONFIDENCE) return { ...IDENTITY_MAPPING, steps: [], confident: false };
  return { scale: a.scale, shiftMs: a.shiftMs, steps: a.steps ?? [], confident: true };
}

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

/**
 * The translation of `cue` (a primary cue): the secondary cue that overlaps it the most, joined with
 * any neighbours that sit mostly inside it (a sentence one file splits over two lines), or undefined.
 * The result keeps the best cue's index.
 */
export function pairedCue(cue: Cue, secondary: Cue[], m: TrackMapping, lookBack = 6): Cue | undefined {
  const s = mapTime(cue.start, m);
  const e = mapTime(cue.end, m);
  const last = lastStartedIndex(secondary, e);
  let best: Cue | undefined;
  let bestOverlap = 0;
  const inside: Cue[] = [];
  for (let j = last; j >= 0 && j >= last - lookBack; j--) {
    const sec = secondary[j];
    const o = overlap(s, e, sec.start, sec.end);
    if (o > bestOverlap) {
      best = sec;
      bestOverlap = o;
    }
    if (o > 0 && o >= 0.6 * Math.max(1, sec.end - sec.start)) inside.push(sec);
  }
  if (!best) return undefined;
  const parts = inside.includes(best) ? inside : [...inside, best];
  if (parts.length === 1) return best;
  parts.sort((a, b) => a.start - b.start);
  return {
    ...best,
    start: parts[0].start,
    end: Math.max(...parts.map((p) => p.end)),
    text: parts.map((p) => p.text).join('\n'),
  };
}

export interface CuePair {
  primary: Cue;
  secondary?: Cue;
}

/** The last `count` primary cues that started at or before `t`, newest last, each with its translation. */
export function recentPairs(
  primary: Cue[],
  secondary: Cue[] | null,
  m: TrackMapping,
  t: number,
  count = 20,
): CuePair[] {
  const i = lastStartedIndex(primary, t);
  const out: CuePair[] = [];
  for (let j = Math.max(0, i - count + 1); j <= i; j++) {
    out.push({ primary: primary[j], secondary: secondary ? pairedCue(primary[j], secondary, m) : undefined });
  }
  return out;
}
