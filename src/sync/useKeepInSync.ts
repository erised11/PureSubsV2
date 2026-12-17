import { useEffect, useRef } from 'react';
import type { Cue } from '../subtitles/types';
import { alignTranscript } from './align';
import type { Transcriber } from './transcriber';

/** How often to listen again while "Keep in sync" is on. */
export const KEEP_SYNC_INTERVAL_MS = 90_000;
/** Each check listens this long (shorter than a manual sync: it only confirms a known position). */
export const KEEP_SYNC_LISTEN_MS = 8_000;
/** Smaller differences aren't worth a visible jump. */
export const MIN_CORRECTION_MS = 400;
/** A check that disagrees by more than this is more likely a mishearing than real drift. */
export const MAX_CORRECTION_MS = 3 * 60_000;

/**
 * Decide whether a background check should move the subtitles: only for a confident match that's
 * noticeably off but not wildly so. Returns the correction (ms) or null.
 */
export function correctionFor(heardMediaTime: number, clockMediaTime: number): number | null {
  const d = heardMediaTime - clockMediaTime;
  if (Math.abs(d) < MIN_CORRECTION_MS || Math.abs(d) > MAX_CORRECTION_MS) return null;
  return d;
}

interface Options {
  enabled: boolean;
  /** Only listen while the subtitles are playing. */
  playing: boolean;
  cues: Cue[];
  transcriber: Transcriber;
  getMediaTime: () => number;
  onSynced: (mediaAtWall: number, wall: number) => void;
  /** A correction was applied (for a toast). */
  onAdjusted?: (jumpMs: number) => void;
}

/**
 * "Keep in sync": every so often, listen for a few seconds and quietly correct drift (a paused
 * film, an ad break, a skipped scene). Uses the same on-device matching as "Sync to audio".
 */
export function useKeepInSync({ enabled, playing, cues, transcriber, getMediaTime, onSynced, onAdjusted }: Options) {
  const latest = useRef({ cues, transcriber, getMediaTime, onSynced, onAdjusted });
  useEffect(() => {
    latest.current = { cues, transcriber, getMediaTime, onSynced, onAdjusted };
  });

  useEffect(() => {
    if (!enabled || !playing) return;
    const ac = new AbortController();
    let timer: ReturnType<typeof setTimeout>;

    const check = async () => {
      const { transcriber: t } = latest.current;
      try {
        if (!t.isAvailable()) return;
        const hint = latest.current.getMediaTime();
        const rec = await t.listen(KEEP_SYNC_LISTEN_MS, ac.signal);
        if (ac.signal.aborted) return;
        const result = alignTranscript(latest.current.cues, rec.segments, { hintMediaTime: hint, minConfidence: 0.7 });
        if (!result) return;
        // Compare at the same wall moment: where the clock had media when recording started.
        const clockAtRecording = latest.current.getMediaTime() - (Date.now() - rec.startedAt);
        const jump = correctionFor(result.mediaAtRecordingStart, clockAtRecording);
        if (jump === null) return;
        latest.current.onSynced(result.mediaAtRecordingStart, rec.startedAt);
        latest.current.onAdjusted?.(jump);
      } catch {
        // A failed background check is silent; the next one tries again.
      } finally {
        if (!ac.signal.aborted) timer = setTimeout(check, KEEP_SYNC_INTERVAL_MS);
      }
    };
    // First check soon after turning on (or resuming), then on the interval.
    timer = setTimeout(check, 5_000);
    return () => {
      ac.abort();
      clearTimeout(timer);
    };
  }, [enabled, playing]);
}
