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
