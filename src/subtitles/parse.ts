import type { Cue } from './types';

const TIMING =
  /(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})\s*-->\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{1,2})[,.](\d{1,3})/;

function toMs(h: string | undefined, m: string, s: string, frac: string): number {
  const ms = Number(frac.padEnd(3, '0'));
  return ((Number(h ?? 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + ms;
}

/** Remove HTML-ish tags (<i>, <b>, <font …>), ASS overrides ({\an8}) and VTT voice/class tags. */
export function stripTags(text: string): string {
  return text
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function isWhollyItalic(raw: string): boolean {
  const t = raw.trim();
  return /^(\{\\[^}]*\})?<i>/i.test(t) && /<\/i>$/i.test(t);
}

/**
 * Parse SRT or WebVTT text into cues sorted by start time.
 * Tolerant of BOMs, CRLF, missing indices, VTT headers/NOTE/STYLE blocks and malformed blocks.
 */
export function parseSubtitles(input: string): Cue[] {
  const text = input.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const blocks = text.split(/\n{2,}/);
  const cues: Cue[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim() !== '' || false);
    const timingIdx = lines.findIndex((l) => TIMING.test(l));
    if (timingIdx === -1) continue; // header, NOTE, STYLE or garbage
    const m = TIMING.exec(lines[timingIdx])!;
    const start = toMs(m[1], m[2], m[3], m[4]);
    const end = toMs(m[5], m[6], m[7], m[8]);
    const rawLines = lines.slice(timingIdx + 1);
    const raw = rawLines.join('\n');
    const body = rawLines
      .map((l) => stripTags(l).trim())
      .filter((l) => l.length > 0)
      .join('\n');
    if (!body || end <= start) continue;
    cues.push({ index: 0, start, end, text: body, italic: isWhollyItalic(raw) });
  }

  cues.sort((a, b) => a.start - b.start);
  cues.forEach((c, i) => (c.index = i));
  return cues;
}

export function formatTimestamp(ms: number): string {
  const sign = ms < 0 ? '-' : '';
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${sign}${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
