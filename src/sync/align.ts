import type { Cue } from '../subtitles/types';
import { isContentWord, tokenize } from './normalize';

/** A transcribed speech segment. Times are ms relative to when recording started. */
export interface TranscriptSegment {
  text: string;
  start: number;
  end: number;
}

export interface AlignOptions {
  /** Where we currently think the media is (ms) at recording start; nearby matches get a bonus. */
  hintMediaTime?: number;
  /** Minimum confidence (0..1) to accept a result. */
  minConfidence?: number;
  /** Hypotheses within this many ms of each other agree. */
  clusterMs?: number;
}

export interface AlignResult {
  /** Media time (ms) at the moment recording started. */
  mediaAtRecordingStart: number;
  confidence: number;
  /** Number of transcript words that matched subtitle words in the winning cluster. */
  matchedWords: number;
  /** Cue indices that matched (for UI feedback). */
  cueIndices: number[];
}

interface StreamToken {
  token: string;
  time: number;
  cue: number;
}

interface Hypothesis {
  offset: number;
  weight: number;
  matched: number;
  cues: number[];
}

/** Flatten cues into one token stream with each word's estimated media time. */
export function buildStream(cues: Cue[]): StreamToken[] {
  const out: StreamToken[] = [];
  for (const c of cues) {
    const toks = tokenize(c.text);
    const dur = c.end - c.start;
    toks.forEach((token, k) => {
      out.push({ token, time: c.start + ((k + 0.5) / toks.length) * dur, cue: c.index });
    });
  }
  return out;
}

/** LCS between a and b; returns matched index pairs [i in a, j in b]. */
export function lcsPairs(a: string[], b: string[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const pairs: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      pairs.push([i, j]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return pairs;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Build an index token -> stream positions. */
function indexStream(stream: StreamToken[]): Map<string, number[]> {
  const idx = new Map<string, number[]>();
  stream.forEach((t, p) => {
    if (!isContentWord(t.token)) return;
    const list = idx.get(t.token);
    if (list) list.push(p);
    else idx.set(t.token, [p]);
  });
  return idx;
}

/** Candidate offset hypotheses for one transcript segment. */
function segmentHypotheses(seg: TranscriptSegment, stream: StreamToken[], index: Map<string, number[]>): Hypothesis[] {
  const toks = tokenize(seg.text);
  const content = toks.filter(isContentWord);
  if (toks.length < 3 || content.length < 2) return [];

  // Hough-style voting for where the segment starts in the stream, using content words.
  const votes = new Map<number, number>();
  toks.forEach((tok, i) => {
    if (!isContentWord(tok)) return;
    for (const p of index.get(tok) ?? []) {
      // Bucket by 4 tokens so small insertions/deletions still agree.
      const b = Math.round((p - i) / 4);
      votes.set(b, (votes.get(b) ?? 0) + 1);
    }
  });
  const minVotes = Math.max(2, Math.ceil(content.length * 0.3));
  const candidates = [...votes.entries()]
    .filter(([, v]) => v >= minVotes)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);

  const segDur = Math.max(1, seg.end - seg.start);
  const hyps: Hypothesis[] = [];
  for (const [bucket] of candidates) {
    const from = Math.max(0, bucket * 4 - 6);
    const to = Math.min(stream.length, bucket * 4 + toks.length + 6);
    const window = stream.slice(from, to);
    const pairs = lcsPairs(
      toks,
      window.map((w) => w.token),
    );
    const contentMatched = pairs.filter(([i]) => isContentWord(toks[i])).length;
    const similarity = pairs.length / toks.length;
    if (contentMatched < 2 || similarity < 0.4) continue;

    const offsets = pairs.map(([i, j]) => {
      const segTime = seg.start + ((i + 0.5) / toks.length) * segDur;
      return window[j].time - segTime;
    });
    hyps.push({
      offset: median(offsets),
      // Long matches are far less likely to be coincidence, so weight grows quadratically.
      weight: similarity * contentMatched * contentMatched,
      matched: pairs.length,
      cues: [...new Set(pairs.map(([, j]) => window[j].cue))],
    });
  }
  return hyps;
}

/**
 * Align a short transcript of the audio against subtitle cues.
 * Returns where the media was when recording started, or null if not confident.
 */
export function alignTranscript(
  cues: Cue[],
  segments: TranscriptSegment[],
  opts: AlignOptions = {},
): AlignResult | null {
  const clusterMs = opts.clusterMs ?? 1500;
  const minConfidence = opts.minConfidence ?? 0.6;
  const stream = buildStream(cues);
  const index = indexStream(stream);

  const hyps = segments.flatMap((s) => segmentHypotheses(s, stream, index));
  if (hyps.length === 0) return null;

  if (opts.hintMediaTime !== undefined) {
    for (const h of hyps) {
      if (Math.abs(h.offset - opts.hintMediaTime) < 10 * 60_000) h.weight *= 1.25;
    }
  }

  // Cluster: for each hypothesis, sum weights of those within clusterMs. Pick the heaviest.
  const clusterOf = (h: Hypothesis) => hyps.filter((o) => Math.abs(o.offset - h.offset) <= clusterMs);
  const weightOf = (members: Hypothesis[]) => members.reduce((a, m) => a + m.weight, 0);
  let best: Hypothesis[] = [];
  let bestWeight = 0;
  for (const h of hyps) {
    const members = clusterOf(h);
    const w = weightOf(members);
    if (w > bestWeight) {
      bestWeight = w;
      best = members;
    }
  }
  const bestCenter = best.reduce((a, h) => a + h.offset * h.weight, 0) / bestWeight;
  // Runner-up: the heaviest cluster clearly separate from the winner.
  let secondWeight = 0;
  for (const h of hyps) {
    if (Math.abs(h.offset - bestCenter) <= clusterMs * 2) continue;
    secondWeight = Math.max(secondWeight, weightOf(clusterOf(h)));
  }
  const matchedWords = best.reduce((a, h) => a + h.matched, 0);
  // Margin over the runner-up (0.5 = tie, 1 = unopposed), scaled down when evidence is thin.
  const confidence = (bestWeight / (bestWeight + secondWeight)) * Math.min(1, matchedWords / 6);
  if (confidence < minConfidence) return null;

  return {
    mediaAtRecordingStart: Math.round(bestCenter),
    confidence,
    matchedWords,
    cueIndices: [...new Set(best.flatMap((h) => h.cues))].sort((a, b) => a - b),
  };
}
