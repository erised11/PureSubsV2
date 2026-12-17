import type { TranscriptSegment } from './align';

export interface Recording {
  segments: TranscriptSegment[];
  /** Wall-clock ms (Date.now) when the audio capture began. Segment times are relative to it. */
  startedAt: number;
}

export interface Transcriber {
  /** Whether the native pieces (mic + whisper) exist in this build. */
  isAvailable(): boolean;
  /** Ask for mic permission and download the model if needed. */
  prepare(onProgress?: (fraction: number) => void): Promise<void>;
  /** Record `durationMs` of audio and transcribe it. Abortable. */
  listen(durationMs: number, signal?: AbortSignal): Promise<Recording>;
}

/**
 * Placeholder used until the on-device Whisper module is added (phase 6, needs a dev build).
 * Expo Go cannot load custom native code, so auto-sync reports itself as unavailable there.
 */
export const unavailableTranscriber: Transcriber = {
  isAvailable: () => false,
  prepare: async () => {
    throw new Error('Auto-sync needs the PureSubs development build.');
  },
  listen: async () => {
    throw new Error('Auto-sync needs the PureSubs development build.');
  },
};

let current: Transcriber = unavailableTranscriber;

export function getTranscriber(): Transcriber {
  return current;
}

/** Swap the implementation (the Whisper one in dev builds, fakes in tests). */
export function setTranscriber(t: Transcriber): void {
  current = t;
}
