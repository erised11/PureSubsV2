import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { useMemo, useRef } from 'react';
import { TurboModuleRegistry } from 'react-native';
import {
  joinInt16,
  resampleInt16,
  rmsLevel,
  toMonoInt16,
  WHISPER_SAMPLE_RATE,
  whisperLanguage,
  withTimeout,
} from './pcm';
import type { Recording, Transcriber } from './transcriber';
import { downloadedModelUri, ensureModel } from './whisperModel';

/** The part of whisper.rn's API used here (see node_modules/whisper.rn/src/index.ts). */
interface WhisperContext {
  transcribeData(
    data: ArrayBuffer,
    options?: { language?: string; tokenTimestamps?: boolean; maxLen?: number },
  ): {
    stop: () => Promise<void>;
    promise: Promise<{ isAborted: boolean; segments: { text: string; t0: number; t1: number }[] }>;
  };
}
interface WhisperModule {
  initWhisper(options: { filePath: string; useGpu?: boolean }): Promise<WhisperContext>;
}

/** whisper.rn is native code: it loads in the dev/TestFlight build, not in Expo Go. */
let whisperModule: WhisperModule | null | undefined;
function loadWhisper(): WhisperModule | null {
  if (whisperModule === undefined) {
    // In Expo Go the JS loads fine but the native half is missing.
    if (!TurboModuleRegistry.get('RNWhisper')) return (whisperModule = null);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      whisperModule = require('whisper.rn/index') as WhisperModule;
    } catch {
      whisperModule = null;
    }
  }
  return whisperModule;
}

/**
 * Limits for each step, so a stuck step ends with a message saying which one instead of spinning
 * forever. Generous: on a recent iPhone, loading takes ~1–2 s and transcribing 12 s of audio ~2–5 s.
 */
const MODEL_LOAD_TIMEOUT_MS = 60_000;
const MIC_START_TIMEOUT_MS = 5_000;
const TRANSCRIBE_TIMEOUT_MS = 60_000;
/** Below this loudness the mic heard essentially nothing (muted, blocked, or another app has it). */
const SILENCE_RMS = 0.002;

/** Step timings in the dev-server log, to see where a slow or failed sync spent its time. */
function log(step: string, data?: Record<string, unknown>) {
  if (__DEV__) console.log(`[sync] ${step}`, data ?? '');
}

/** Where the downloaded model is, once `prepare` has made sure it's there. */
let readyModelUri: string | null = null;

/** One model in memory for the whole app; loading it takes a second or two. */
let context: Promise<WhisperContext> | null = null;
function getContext(modelUri: string): Promise<WhisperContext> {
  const w = loadWhisper();
  if (!w) return Promise.reject(new Error('Auto-sync isn’t available in this build.'));
  const created =
    context ??
    withTimeout(
      w.initWhisper({ filePath: modelUri, useGpu: true }),
      MODEL_LOAD_TIMEOUT_MS,
      'Loading speech recognition took too long. Close and reopen PureSubs, then try again.',
    ).catch((e: unknown) => {
      context = null;
      log('model load failed', { error: String(e) });
      throw e;
    });
  context = created;
  return created;
}

/**
 * Load the model into memory in the background if it's already downloaded (never downloads), so
 * the first sync doesn't wait for it. Call when the viewer opens. Once loaded it stays loaded until
 * the app closes.
 */
export function preloadWhisper(): void {
  if (context || !loadWhisper()) return;
  try {
    const uri = downloadedModelUri();
    if (!uri) return;
    readyModelUri = uri;
    const t0 = Date.now();
    getContext(uri)
      .then(() => log('model preloaded', { ms: Date.now() - t0 }))
      .catch(() => {});
  } catch {
    // Not worth surfacing: the next sync loads it (and explains any problem).
  }
}

function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new Error('aborted'));
    });
  });
}

/**
 * Hears the film through the microphone and transcribes it on the phone with Whisper, in the
 * language of the subtitles (`language`, an OpenSubtitles code). Audio never leaves the device.
 */
export function useWhisperTranscriber(language: string | undefined): Transcriber {
  const capture = useRef<{ chunks: ArrayBuffer[]; rate: number; startedAt: number | null } | null>(null);
  const { stream } = useAudioStream({
    sampleRate: WHISPER_SAMPLE_RATE,
    channels: 1,
    encoding: 'int16',
    onBuffer: (b) => {
      const c = capture.current;
      if (!c) return;
      // The first buffer arrives once it's full: its audio started that long ago.
      const channels = Math.max(1, b.channels || 1);
      const mono = toMonoInt16(b.data, channels);
      if (c.startedAt === null) {
        c.startedAt = Date.now() - ((mono.byteLength >> 1) / b.sampleRate) * 1000;
        log('first audio buffer', { sampleRate: b.sampleRate, channels });
      }
      c.chunks.push(mono);
      c.rate = b.sampleRate;
    },
  });

  return useMemo<Transcriber>(() => {
    return {
      isAvailable: () => !!loadWhisper(),

      prepare: async (onProgress) => {
        const { granted } = await requestRecordingPermissionsAsync();
        if (!granted) {
          throw new Error('PureSubs needs the microphone to hear the film. Turn it on in Settings › PureSubs.');
        }
        const t0 = Date.now();
        readyModelUri = await ensureModel(onProgress);
        log('model file ready', { ms: Date.now() - t0 });
        const t1 = Date.now();
        await getContext(readyModelUri);
        log('model loaded', { ms: Date.now() - t1 });
      },

      listen: async (durationMs, signal): Promise<Recording> => {
        const ctx = await getContext(readyModelUri ?? (await ensureModel()));
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        capture.current = { chunks: [], rate: WHISPER_SAMPLE_RATE, startedAt: null };
        const requestedAt = Date.now();
        const cap = capture.current;
        try {
          await withTimeout(
            stream.start(),
            MIC_START_TIMEOUT_MS,
            'The microphone didn’t start. Close other apps that use it (calls, recorders) and try again.',
          );
          log('mic started', { ms: Date.now() - requestedAt });
          await wait(durationMs, signal);
        } finally {
          stream.stop();
          capture.current = null;
          setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        }
        const pcm = resampleInt16(joinInt16(cap.chunks), cap.rate, WHISPER_SAMPLE_RATE);
        const level = rmsLevel(pcm);
        log('captured', { seconds: +(pcm.length / WHISPER_SAMPLE_RATE).toFixed(1), buffers: cap.chunks.length, level: +level.toFixed(4) });
        if (pcm.length < WHISPER_SAMPLE_RATE) {
          throw new Error('No sound came through the microphone. Check that PureSubs is allowed to use it in Settings.');
        }
        if (level < SILENCE_RMS) {
          throw new Error('The microphone only heard silence. Turn the film up or move the phone closer to the speaker.');
        }

        const t0 = Date.now();
        const job = ctx.transcribeData(pcm.buffer as ArrayBuffer, {
          language: whisperLanguage(language),
          // Short segments with token timing place each phrase more precisely in the subtitles.
          tokenTimestamps: true,
          maxLen: 60,
        });
        const onAbort = () => void job.stop();
        signal?.addEventListener('abort', onAbort);
        try {
          const { segments, isAborted } = await withTimeout(
            job.promise,
            TRANSCRIBE_TIMEOUT_MS,
            'Recognising the dialogue took too long. Close other apps and try again.',
            onAbort,
          );
          if (isAborted) throw new Error('aborted');
          log('transcribed', { ms: Date.now() - t0, segments: segments.length, text: segments.map((x) => x.text).join(' ').slice(0, 160) });
          return {
            startedAt: cap.startedAt ?? requestedAt,
            // Whisper times are in 10 ms units.
            segments: segments
              .map((s) => ({ text: s.text.trim(), start: s.t0 * 10, end: s.t1 * 10 }))
              .filter((s) => s.text && !/^\[.*\]$|^\(.*\)$/.test(s.text)),
          };
        } finally {
          signal?.removeEventListener('abort', onAbort);
        }
      },
    };
  }, [stream, language]);
}
