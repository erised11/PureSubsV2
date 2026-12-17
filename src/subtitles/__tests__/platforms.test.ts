import type { SubtitleFile } from '../../../shared/opensubtitles';
import { matchesPlatform, recommendFile } from '../platforms';

const file = (fileId: number, release: string, downloads: number, extra: Partial<SubtitleFile> = {}): SubtitleFile =>
  ({
    fileId,
    release,
    fileName: `${release}.srt`,
    downloads,
    trusted: false,
    hearingImpaired: false,
    fps: null,
    ...extra,
  }) as SubtitleFile;

describe('platform matching', () => {
  it('recognises service tags in release names', () => {
    expect(matchesPlatform(file(1, 'Dark.S01E01.1080p.NF.WEB-DL.DDP5.1', 0), 'netflix')).toBe(true);
    expect(matchesPlatform(file(1, 'The.Boys.S01E01.AMZN.WEBRip', 0), 'prime')).toBe(true);
    expect(matchesPlatform(file(1, 'Loki.S01E01.DSNP.WEB-DL', 0), 'disney')).toBe(true);
    expect(matchesPlatform(file(1, 'Dune.2021.1080p.BluRay.x264', 0), 'cinema')).toBe(true);
    // Not fooled by tags inside words.
    expect(matchesPlatform(file(1, 'Inferno.2016.1080p.WEB', 0), 'netflix')).toBe(false);
    expect(matchesPlatform(file(1, 'Anything', 0), '')).toBe(false);
  });
});

describe('recommendFile', () => {
  const files = [
    file(1, 'Dark.S01E01.720p.WEBRip', 9000),
    file(2, 'Dark.S01E01.1080p.NF.WEB-DL', 400),
    file(3, 'Dark.S01E01.NF.WEB-DL.SDH', 2000, { hearingImpaired: true }),
  ];

  it('prefers a file from the user’s platform over a more popular one', () => {
    expect(recommendFile(files, 'netflix')).toEqual({ file: files[1], platformMatch: true });
  });

  it('falls back to the most popular file when nothing matches or no platform is set', () => {
    expect(recommendFile(files, 'disney')).toEqual({ file: files[0], platformMatch: false });
    expect(recommendFile(files, '')).toEqual({ file: files[0], platformMatch: false });
    expect(recommendFile([], 'netflix')).toBeUndefined();
  });
});
