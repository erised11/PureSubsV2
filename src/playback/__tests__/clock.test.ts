import { createClock, mediaTime, nudge, pause, play, resyncTo, seek, setOffset, togglePlay } from '../clock';

describe('playback clock', () => {
  it('starts paused at the given time', () => {
    const c = createClock(5000, 100);
    expect(c.playing).toBe(false);
    expect(mediaTime(c, 10_000)).toBe(5000);
  });

  it('advances while playing', () => {
    const c = play(createClock(0, 0), 1000);
    expect(mediaTime(c, 1000)).toBe(0);
    expect(mediaTime(c, 3500)).toBe(2500);
  });

  it('freezes on pause and resumes from same point', () => {
    let c = play(createClock(0, 0), 0);
    c = pause(c, 4000);
    expect(mediaTime(c, 9000)).toBe(4000);
    c = play(c, 10_000);
    expect(mediaTime(c, 11_000)).toBe(5000);
  });

  it('play/pause are idempotent and toggle flips', () => {
    const c = play(createClock(0, 0), 0);
    expect(play(c, 500)).toBe(c);
    const p = togglePlay(c, 1000);
    expect(p.playing).toBe(false);
    expect(pause(p, 2000)).toBe(p);
    expect(togglePlay(p, 3000).playing).toBe(true);
  });

  it('nudge shifts media time by the delta, cumulatively', () => {
    let c = play(createClock(0, 0), 0);
    c = nudge(c, 500);
    c = nudge(c, -100);
    expect(c.offset).toBe(400);
    expect(mediaTime(c, 1000)).toBe(1400);
    expect(mediaTime(setOffset(c, 0), 1000)).toBe(1000);
  });

  it('never reports negative media time', () => {
    const c = nudge(createClock(0, 0), -5000);
    expect(mediaTime(c, 0)).toBe(0);
  });

  it('seek lands exactly on the target, keeping the offset', () => {
    let c = nudge(play(createClock(0, 0), 0), 2000);
    c = seek(c, 60_000, 5000);
    expect(mediaTime(c, 5000)).toBe(60_000);
    expect(mediaTime(c, 6000)).toBe(61_000);
    expect(c.offset).toBe(2000);
  });

  it('resyncTo anchors to the recording start, accounting for processing delay', () => {
    let c = nudge(pause(createClock(1000, 0), 0), 7000);
    // Recording started at wall 10_000 when the movie was at 42:00. Result arrives at wall 14_500.
    c = resyncTo(c, 2_520_000, 10_000, 14_500);
    expect(c.playing).toBe(true);
    expect(c.offset).toBe(0);
    expect(mediaTime(c, 14_500)).toBe(2_524_500);
    expect(mediaTime(c, 15_500)).toBe(2_525_500);
  });
});
