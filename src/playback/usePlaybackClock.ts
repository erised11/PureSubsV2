import { useCallback, useEffect, useRef, useState } from 'react';
import * as Clock from './clock';

const now = () => Date.now();

/**
 * React wrapper around the pure clock. Re-renders ~20x/second while playing.
 * Media times are in ms.
 */
export function usePlaybackClock(initialMs = 0, initialOffsetMs = 0, tickMs = 50) {
  const [clock, setClockState] = useState<Clock.ClockState>(() =>
    Clock.setOffset(Clock.createClock(initialMs, now()), initialOffsetMs),
  );
  const clockRef = useRef(clock);
  const [time, setTime] = useState(() => Clock.mediaTime(clock, now()));

  const setClock = useCallback((next: Clock.ClockState) => {
    clockRef.current = next;
    setClockState(next);
    setTime(Clock.mediaTime(next, now()));
  }, []);

  useEffect(() => {
    if (!clock.playing) return;
    const id = setInterval(() => setTime(Clock.mediaTime(clockRef.current, now())), tickMs);
    return () => clearInterval(id);
  }, [clock.playing, tickMs]);

  const apply = useCallback(
    (fn: (c: Clock.ClockState, t: number) => Clock.ClockState) => setClock(fn(clockRef.current, now())),
    [setClock],
  );

  return {
    time,
    clock,
    /** Snapshot without waiting for a render. */
    getClock: () => clockRef.current,
    now,
    setClock,
    play: () => apply(Clock.play),
    pause: () => apply(Clock.pause),
    toggle: () => apply(Clock.togglePlay),
    seek: (ms: number) => apply((c, t) => Clock.seek(c, ms, t)),
    nudge: (deltaMs: number) => apply((c) => Clock.nudge(c, deltaMs)),
    setOffset: (ms: number) => apply((c) => Clock.setOffset(c, ms)),
    resyncTo: (mediaAtWall: number, wall: number) => apply((c, t) => Clock.resyncTo(c, mediaAtWall, wall, t)),
  };
}

export type PlaybackControls = ReturnType<typeof usePlaybackClock>;
