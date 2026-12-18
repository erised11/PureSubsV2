import { Directory, File, Paths } from 'expo-file-system';

/**
 * Multilingual Whisper "base" model, 5-bit quantised (~60 MB): accurate enough to recognise film
 * dialogue in the language being learned, small and fast enough for a phone. Downloaded on first use.
 */
export const WHISPER_MODEL = {
  name: 'ggml-base-q5_1.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin',
  /** Smallest plausible size: anything below is a broken download. */
  minBytes: 50_000_000,
};

/** Give up on the download when no data has arrived for this long. */
const DOWNLOAD_STALL_MS = 30_000;

function modelFile(): File {
  const dir = new Directory(Paths.document, 'models');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, WHISPER_MODEL.name);
}

export function modelReady(): boolean {
  const f = modelFile();
  return f.exists && (f.size ?? 0) >= WHISPER_MODEL.minBytes;
}

/** The model's file uri if it's already downloaded, without downloading it. */
export function downloadedModelUri(): string | null {
  return modelReady() ? modelFile().uri : null;
}

/** The model's file uri, downloading it first if needed. */
export async function ensureModel(onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<string> {
  const file = modelFile();
  if (modelReady()) return file.uri;
  if (file.exists) file.delete();
  // A download that stops moving would otherwise sit at the same percentage forever.
  const stall = new AbortController();
  const onCallerAbort = () => stall.abort();
  signal?.addEventListener('abort', onCallerAbort);
  let stallTimer: ReturnType<typeof setTimeout> | undefined;
  const armStallTimer = () => {
    clearTimeout(stallTimer);
    stallTimer = setTimeout(() => stall.abort(), DOWNLOAD_STALL_MS);
  };
  armStallTimer();
  try {
    await File.downloadFileAsync(WHISPER_MODEL.url, file, {
      idempotent: true,
      signal: stall.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        armStallTimer();
        if (totalBytes > 0) onProgress?.(bytesWritten / totalBytes);
      },
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    if (file.exists) file.delete();
    throw new Error(
      stall.signal.aborted
        ? 'The speech model download stopped (about 60 MB). Check your connection, ideally Wi-Fi, and try again.'
        : 'Couldn’t download the speech model (about 60 MB). Check your connection and try again.',
    );
  } finally {
    clearTimeout(stallTimer);
    signal?.removeEventListener('abort', onCallerAbort);
  }
  if (!modelReady()) {
    if (file.exists) file.delete();
    throw new Error('The speech model download was incomplete. Please try again.');
  }
  return file.uri;
}
