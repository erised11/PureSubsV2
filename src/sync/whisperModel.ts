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

function modelFile(): File {
  const dir = new Directory(Paths.document, 'models');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, WHISPER_MODEL.name);
}

export function modelReady(): boolean {
  const f = modelFile();
  return f.exists && (f.size ?? 0) >= WHISPER_MODEL.minBytes;
}

/** The model's file uri, downloading it first if needed. */
export async function ensureModel(onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<string> {
  const file = modelFile();
  if (modelReady()) return file.uri;
  if (file.exists) file.delete();
  try {
    await File.downloadFileAsync(WHISPER_MODEL.url, file, {
      idempotent: true,
      signal,
      onProgress: ({ bytesWritten, totalBytes }) => totalBytes > 0 && onProgress?.(bytesWritten / totalBytes),
    });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Couldn’t download the speech model (about 60 MB). Check your connection and try again.');
  }
  if (!modelReady()) {
    if (file.exists) file.delete();
    throw new Error('The speech model download was incomplete. Please try again.');
  }
  return file.uri;
}
