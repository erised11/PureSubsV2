import type { SubtitleFile } from '../../../shared/opensubtitles';
import { pickMatchingFile, releaseTokens } from '../pickFile';

const file = (fileId: number, release: string, extra: Partial<SubtitleFile> = {}): SubtitleFile => ({
  fileId,
  fileName: `${release}.srt`,
  release,
  language: 'en',
  downloads: 100,
  hearingImpaired: false,
  trusted: false,
  fps: 23.976,
  ...extra,
});

describe('releaseTokens', () => {
  it('splits a release name into lowercase tokens', () => {
    expect([...releaseTokens('Dune.Part.Two.2024.1080p.WEB-DL.srt')]).toEqual([
      'dune',
      'part',
      'two',
      '2024',
      '1080p',
      'web',
      'dl',
    ]);
  });
});

describe('pickMatchingFile', () => {
  it('prefers the same release over a more popular one', () => {
    const files = [
      file(1, 'Film.2024.720p.BluRay.x264-GRP', { downloads: 50_000 }),
      file(2, 'Film.2024.1080p.WEB-DL.DDP5.1-ABC', { downloads: 900 }),
    ];
    expect(pickMatchingFile(files, { release: 'Film.2024.1080p.WEB-DL.DDP5.1-ABC' })?.fileId).toBe(2);
  });

  it('falls back to the most downloaded file without a main release', () => {
    const files = [file(1, 'A', { downloads: 10 }), file(2, 'B', { downloads: 5000 })];
    expect(pickMatchingFile(files)?.fileId).toBe(2);
  });

  it('avoids hearing-impaired files when an equal alternative exists', () => {
    const files = [file(1, 'Film.WEB', { hearingImpaired: true }), file(2, 'Film.WEB')];
    expect(pickMatchingFile(files, { release: 'Film.WEB' })?.fileId).toBe(2);
  });

  it('uses matching fps as a tie-breaker', () => {
    const files = [file(1, 'X', { fps: 25 }), file(2, 'Y', { fps: 23.976 })];
    expect(pickMatchingFile(files, { release: 'Other', fps: 23.976 })?.fileId).toBe(2);
  });

  it('returns undefined for no files', () => {
    expect(pickMatchingFile([])).toBeUndefined();
  });
});
