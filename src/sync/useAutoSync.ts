import { useCallback, useRef, useState } from 'react';
import type { Cue } from '../subtitles/types';
import { alignTranscript, type AlignResult } from './align';
import { getTranscriber, type Transcriber } from './transcriber';

export type SyncPhase =
  | { kind: 'idle' }
  | { kind: 'unavailable' }
  | { kind: 'preparing'; progress: number }
  | { kind: 'listening' }
  | { kind: 'matching' }
  | { kind: 'success'; result: AlignResult; jumpMs: number }
  | { kind: 'failed'; reason: string };

export const LISTEN_MS = 12_000;

interface Options {
  cues: Cue[];
  /** Current media time, used as a tie-breaker hint for repeated lines. */
  getMediaTime: () => number;
  /** Apply the result: media was at `mediaAtWall` at wall time `wall`. */
  onSynced: (mediaAtWall: number, wall: number) => void;
  transcriber?: Transcriber;
}

export function useAutoSync({ cues, getMediaTime, onSynced, transcriber }: Options) {
  const [phase, setPhase] = useState<SyncPhase>({ kind: 'idle' });
  const abortRef = useRef<AbortController | null>(null);

  const start = useCallback(async () => {
    const t = transcriber ?? getTranscriber();
    if (!t.isAvailable()) {
      setPhase({ kind: 'unavailable' });
      return;
    }
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      setPhase({ kind: 'preparing', progress: 0 });
      await t.prepare((p) => setPhase({ kind: 'preparing', progress: p }));
      if (ac.signal.aborted) return;
      setPhase({ kind: 'listening' });
      const hintBefore = getMediaTime();
      const rec = await t.listen(LISTEN_MS, ac.signal);
      if (ac.signal.aborted) return;
      setPhase({ kind: 'matching' });
      const result = alignTranscript(cues, rec.segments, { hintMediaTime: hintBefore });
      if (!result) {
        setPhase({
          kind: 'failed',
          reason: rec.segments.length
            ? "Couldn't match what we heard to these subtitles. Try again during dialogue, or use tap-to-sync."
            : "Didn't catch any dialogue. Move closer to the speaker and try again.",
        });
        return;
      }
      // How far we jump compared to where the clock thought we were at recording start.
      const jumpMs = result.mediaAtRecordingStart - hintBefore;
      onSynced(result.mediaAtRecordingStart, rec.startedAt);
      setPhase({ kind: 'success', result, jumpMs });
    } catch (e) {
      if (ac.signal.aborted) return;
      setPhase({ kind: 'failed', reason: e instanceof Error ? e.message : 'Sync failed' });
    }
  }, [cues, getMediaTime, onSynced, transcriber]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    setPhase({ kind: 'idle' });
  }, []);

  return { phase, start, cancel, reset: () => setPhase({ kind: 'idle' }) };
}
