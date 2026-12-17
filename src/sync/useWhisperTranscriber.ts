import { requestRecordingPermissionsAsync, setAudioModeAsync, useAudioStream } from 'expo-audio';
import { useMemo, useRef } from 'react';
import { TurboModuleRegistry } from 'react-native';
import { joinInt16, resampleInt16, WHISPER_SAMPLE_RATE, whisperLanguage } from './pcm';
import type { Recording, Transcriber } from './transcriber';
import { ensureModel } from './whisperModel';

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

/** Where the downloaded model is, once `prepare` has made sure it's there. */
let readyModelUri: string | null = null;

/** One model in memory for the whole app; loading it takes a second or two. */
let context: Promise<WhisperContext> | null = null;
function getContext(modelUri: string): Promise<WhisperContext> {
  const w = loadWhisper();
  if (!w) return Promise.reject(new Error('Auto-sync isn’t available in this build.'));
  const created =
    context ??
    w.initWhisper({ filePath: modelUri, useGpu: true }).catch((e: unknown) => {
      context = null;
      throw e;
    });
  context = created;
  return created;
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
      if (c.startedAt === null) c.startedAt = Date.now() - ((b.data.byteLength >> 1) / b.sampleRate) * 1000;
      c.chunks.push(b.data);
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
        readyModelUri = await ensureModel(onProgress);
        await getContext(readyModelUri);
      },

      listen: async (durationMs, signal): Promise<Recording> => {
        const ctx = await getContext(readyModelUri ?? (await ensureModel()));
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        capture.current = { chunks: [], rate: WHISPER_SAMPLE_RATE, startedAt: null };
        const requestedAt = Date.now();
        try {
          await stream.start();
          await wait(durationMs, signal);
        } finally {
          stream.stop();
          setAudioModeAsync({ allowsRecording: false }).catch(() => {});
        }
        const cap = capture.current;
        capture.current = null;
        const pcm = resampleInt16(joinInt16(cap.chunks), cap.rate, WHISPER_SAMPLE_RATE);
        if (pcm.length < WHISPER_SAMPLE_RATE) return { segments: [], startedAt: requestedAt };

        const job = ctx.transcribeData(pcm.buffer as ArrayBuffer, {
          language: whisperLanguage(language),
          // Short segments with token timing place each phrase more precisely in the subtitles.
          tokenTimestamps: true,
          maxLen: 60,
        });
        const onAbort = () => void job.stop();
        signal?.addEventListener('abort', onAbort);
        try {
          const { segments, isAborted } = await job.promise;
          if (isAborted) throw new Error('aborted');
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
