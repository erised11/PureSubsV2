import type { Cue } from './types';

/**
 * Index of the last cue whose start <= t (binary search), or -1.
 * Cues must be sorted by start.
 */
export function lastStartedIndex(cues: Cue[], t: number): number {
  let lo = 0;
  let hi = cues.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (cues[mid].start <= t) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * All cues active at time t (start <= t < end). Overlapping cues are returned in start order.
 * Looks back a few cues to catch long cues that overlap later-starting ones.
 */
export function activeCues(cues: Cue[], t: number, lookBack = 4): Cue[] {
  const i = lastStartedIndex(cues, t);
  if (i < 0) return [];
  const out: Cue[] = [];
  for (let j = Math.max(0, i - lookBack); j <= i; j++) {
    if (cues[j].start <= t && t < cues[j].end) out.push(cues[j]);
  }
  return out;
}

/** The next cue starting strictly after t, or undefined. */
export function nextCue(cues: Cue[], t: number): Cue | undefined {
  return cues[lastStartedIndex(cues, t) + 1];
}
