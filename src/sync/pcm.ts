/** Raw microphone audio helpers. Whisper wants 16 kHz mono signed 16-bit PCM. */

export const WHISPER_SAMPLE_RATE = 16_000;

/** Join captured buffers (int16 little-endian) into one array. */
export function joinInt16(chunks: ArrayBuffer[]): Int16Array {
  const total = chunks.reduce((n, c) => n + (c.byteLength >> 1), 0);
  const out = new Int16Array(total);
  let at = 0;
  for (const c of chunks) {
    const part = new Int16Array(c, 0, c.byteLength >> 1);
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** Linear-interpolation resample. Good enough for speech recognition; a no-op at the same rate. */
export function resampleInt16(x: Int16Array, from: number, to: number): Int16Array {
  if (from === to || x.length === 0) return x;
  const n = Math.floor((x.length * to) / from);
  const out = new Int16Array(n);
  const step = from / to;
  for (let i = 0; i < n; i++) {
    const pos = i * step;
    const j = Math.floor(pos);
    const f = pos - j;
    const a = x[j];
    const b = x[Math.min(j + 1, x.length - 1)];
    out[i] = Math.round(a + (b - a) * f);
  }
  return out;
}

/** Whisper's language code for an OpenSubtitles one ("pt-br" -> "pt"); "auto" when unknown. */
export function whisperLanguage(code: string | undefined): string {
  const base = (code ?? '').split('-')[0].toLowerCase();
  return /^[a-z]{2,3}$/.test(base) ? base : 'auto';
}

/**
 * Interleaved int16 audio ([L, R, L, R, …]) to mono by averaging channels. The microphone may hand
 * back more channels than asked for; read as mono, stereo plays at half speed and Whisper hears noise.
 */
export function toMonoInt16(data: ArrayBuffer, channels: number): ArrayBuffer {
  if (channels <= 1) return data;
  const x = new Int16Array(data, 0, data.byteLength >> 1);
  const frames = Math.floor(x.length / channels);
  const out = new Int16Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += x[f * channels + c];
    out[f] = Math.round(sum / channels);
  }
  return out.buffer;
}

/** Loudness of int16 audio, 0 (silence) to 1 (full scale). Tells "no sound reached the mic" apart from "no words". */
export function rmsLevel(x: Int16Array): number {
  if (!x.length) return 0;
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += x[i] * x[i];
  return Math.sqrt(sum / x.length) / 32768;
}

/** Reject with `message` if `p` hasn't settled within `ms` (calling `onTimeout` first, e.g. to stop the work). */
export function withTimeout<T>(p: Promise<T>, ms: number, message: string, onTimeout?: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout?.();
      reject(new Error(message));
    }, ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}
