import { demoSrt } from '../demo';
import { formatTimestamp, parseSubtitles, stripTags } from '../parse';

describe('parseSubtitles (SRT)', () => {
  const srt = [
    '1',
    '00:00:01,000 --> 00:00:03,500',
    'Hello there.',
    '',
    '2',
    '00:00:04,000 --> 00:00:06,000',
    '<i>Two lines,</i>',
    '<i>both italic.</i>',
    '',
  ].join('\n');

  it('parses timings and text', () => {
    const cues = parseSubtitles(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toMatchObject({ index: 0, start: 1000, end: 3500, text: 'Hello there.', italic: false });
    expect(cues[1]).toMatchObject({ start: 4000, end: 6000, text: 'Two lines,\nboth italic.' });
  });

  it('marks wholly-italic cues', () => {
    const cues = parseSubtitles('1\n00:00:01,000 --> 00:00:02,000\n<i>Voice over</i>\n');
    expect(cues[0].italic).toBe(true);
  });

  it('handles BOM and CRLF line endings', () => {
    const cues = parseSubtitles('﻿' + srt.replace(/\n/g, '\r\n'));
    expect(cues).toHaveLength(2);
    expect(cues[0].text).toBe('Hello there.');
  });

  it('skips malformed blocks and empty cues', () => {
    const bad =
      'garbage\n\n1\n00:00:01,000 --> 00:00:02,000\n\n2\nnot a timing\ntext\n\n3\n00:00:05,000 --> 00:00:06,000\nok\n';
    const cues = parseSubtitles(bad);
    expect(cues.map((c) => c.text)).toEqual(['ok']);
  });

  it('drops cues whose end is not after start', () => {
    expect(parseSubtitles('1\n00:00:05,000 --> 00:00:05,000\nzero\n')).toHaveLength(0);
  });

  it('sorts out-of-order cues and reindexes', () => {
    const cues = parseSubtitles(
      '1\n00:00:10,000 --> 00:00:11,000\nlater\n\n2\n00:00:01,000 --> 00:00:02,000\nearlier\n',
    );
    expect(cues.map((c) => [c.index, c.text])).toEqual([
      [0, 'earlier'],
      [1, 'later'],
    ]);
  });

  it('handles hours and ASS override tags', () => {
    const cues = parseSubtitles('1\n01:02:03,004 --> 01:02:04,000\n{\\an8}Top text\n');
    expect(cues[0].start).toBe(((1 * 60 + 2) * 60 + 3) * 1000 + 4);
    expect(cues[0].text).toBe('Top text');
  });
});

describe('parseSubtitles (WebVTT)', () => {
  it('parses VTT with header, NOTE, short timestamps and cue settings', () => {
    const vtt = [
      'WEBVTT',
      '',
      'NOTE this is a comment',
      '',
      'intro',
      '00:01.500 --> 00:03.000 align:center',
      '<v Roger>Hi &amp; welcome',
      '',
      '00:00:04.000 --> 00:00:05.000',
      'Second',
    ].join('\n');
    const cues = parseSubtitles(vtt);
    expect(cues).toHaveLength(2);
    expect(cues[0]).toMatchObject({ start: 1500, end: 3000, text: 'Hi & welcome' });
    expect(cues[1]).toMatchObject({ start: 4000, end: 5000, text: 'Second' });
  });
});

describe('helpers', () => {
  it('stripTags removes html and font tags', () => {
    expect(stripTags('<font color="#fff"><b>Bold</b></font>')).toBe('Bold');
  });

  it('formatTimestamp', () => {
    expect(formatTimestamp(0)).toBe('0:00:00');
    expect(formatTimestamp(3_723_000)).toBe('1:02:03');
    expect(formatTimestamp(-5000)).toBe('-0:00:05');
  });
});

describe('built-in demo', () => {
  it('parses into valid, ordered cues', () => {
    const cues = parseSubtitles(demoSrt('es'));
    expect(cues).toHaveLength(13);
    expect(cues[0]).toMatchObject({ start: 2000, end: 5000, text: 'Bienvenido a PureSubs.' });
    expect(cues[4].italic).toBe(true);
    cues.forEach((c, i) => i > 0 && expect(c.start).toBeGreaterThanOrEqual(cues[i - 1].end));
  });

  it('has a translation with the same timing', () => {
    const main = parseSubtitles(demoSrt('es'));
    const tr = parseSubtitles(demoSrt('en'));
    expect(tr.map((c) => [c.start, c.end, c.italic])).toEqual(main.map((c) => [c.start, c.end, c.italic]));
    expect(tr[0].text).toBe('Welcome to PureSubs.');
  });
});
