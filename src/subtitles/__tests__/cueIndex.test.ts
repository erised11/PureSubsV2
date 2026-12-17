import { activeCues, lastStartedIndex, nextCue } from '../cueIndex';
import type { Cue } from '../types';

const cue = (index: number, start: number, end: number, text = `c${index}`): Cue => ({
  index,
  start,
  end,
  text,
  italic: false,
});

const cues = [cue(0, 1000, 2000), cue(1, 3000, 4000), cue(2, 5000, 9000), cue(3, 6000, 7000)];

describe('cueIndex', () => {
  it('lastStartedIndex finds boundaries', () => {
    expect(lastStartedIndex(cues, 0)).toBe(-1);
    expect(lastStartedIndex(cues, 1000)).toBe(0);
    expect(lastStartedIndex(cues, 2999)).toBe(0);
    expect(lastStartedIndex(cues, 3000)).toBe(1);
    expect(lastStartedIndex(cues, 99999)).toBe(3);
    expect(lastStartedIndex([], 5)).toBe(-1);
  });

  it('activeCues: start inclusive, end exclusive', () => {
    expect(activeCues(cues, 1000).map((c) => c.index)).toEqual([0]);
    expect(activeCues(cues, 2000)).toEqual([]);
  });

  it('activeCues: gaps return nothing', () => {
    expect(activeCues(cues, 2500)).toEqual([]);
    expect(activeCues(cues, 500)).toEqual([]);
  });

  it('activeCues: overlapping cues are both returned', () => {
    expect(activeCues(cues, 6500).map((c) => c.index)).toEqual([2, 3]);
    expect(activeCues(cues, 8000).map((c) => c.index)).toEqual([2]);
  });

  it('nextCue', () => {
    expect(nextCue(cues, 0)?.index).toBe(0);
    expect(nextCue(cues, 1500)?.index).toBe(1);
    expect(nextCue(cues, 6500)).toBeUndefined();
  });
});
