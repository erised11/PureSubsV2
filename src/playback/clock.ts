/**
 * Pure playback clock model. Wall time is any monotonic ms source (Date.now / performance.now).
 *
 * mediaTime(now) = anchorMedia + (playing ? now - anchorWall : 0) + offset
 *
 * `offset` is the user's manual timing adjustment in ms. A positive offset moves the subtitles
 * ahead (use it when the subtitles lag behind the audio).
 * Everything returns a new object so it plays nicely with React state / zustand.
 */
export interface ClockState {
  anchorMedia: number;
  anchorWall: number;
  playing: boolean;
  /** Manual delay in ms added to media time. Positive shows later lines sooner. */
  offset: number;
}

export function createClock(startMedia = 0, now = 0): ClockState {
  return { anchorMedia: startMedia, anchorWall: now, playing: false, offset: 0 };
}

/** Media time without the manual offset. */
function baseTime(c: ClockState, now: number): number {
  return c.anchorMedia + (c.playing ? now - c.anchorWall : 0);
}

export function mediaTime(c: ClockState, now: number): number {
  return Math.max(0, baseTime(c, now) + c.offset);
}

export function play(c: ClockState, now: number): ClockState {
  if (c.playing) return c;
  return { ...c, anchorWall: now, playing: true };
}

export function pause(c: ClockState, now: number): ClockState {
  if (!c.playing) return c;
  return { ...c, anchorMedia: baseTime(c, now), anchorWall: now, playing: false };
}

export function togglePlay(c: ClockState, now: number): ClockState {
  return c.playing ? pause(c, now) : play(c, now);
}

/** Jump so that mediaTime(now) === target (offset preserved). */
export function seek(c: ClockState, target: number, now: number): ClockState {
  return { ...c, anchorMedia: target - c.offset, anchorWall: now };
}

/** Adjust the manual offset. Positive delta moves subtitles forward (use when subs lag the audio). */
export function nudge(c: ClockState, deltaMs: number): ClockState {
  return { ...c, offset: c.offset + deltaMs };
}

export function setOffset(c: ClockState, offsetMs: number): ClockState {
  return { ...c, offset: offsetMs };
}

/**
 * Auto-sync: we learned that the media was at `mediaAtWall` at wall time `wall`
 * (typically when recording started). Re-anchor so the clock agrees, keep it playing,
 * and fold any manual offset into the anchor (offset reset to 0) so the result is exact.
 */
export function resyncTo(c: ClockState, mediaAtWall: number, wall: number, now: number): ClockState {
  const mediaNow = mediaAtWall + (now - wall);
  return { anchorMedia: mediaNow, anchorWall: now, playing: true, offset: 0 };
}
