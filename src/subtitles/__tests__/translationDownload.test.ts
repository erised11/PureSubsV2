import type { LibraryItem } from '../../store/libraryStore';
import { titleRefOf } from '../translationDownload';

// The API client pulls in auth and billing native modules; these tests only cover pure helpers.
jest.mock('../../api/backend', () => ({ searchSubtitles: jest.fn(), downloadSubtitle: jest.fn() }));

const base: LibraryItem = {
  id: 'movie-1-en',
  title: 'T',
  release: 'r',
  language: 'en',
  fileUri: 'file:///x.srt',
  durationMs: 1,
  positionMs: 0,
  offsetMs: 0,
  addedAt: 0,
  updatedAt: 0,
};

describe('titleRefOf', () => {
  it('maps movies', () => {
    expect(titleRefOf({ ...base, type: 'movie', tmdbId: 1 })).toEqual({
      type: 'movie',
      tmdbId: 1,
      season: null,
      episode: null,
    });
  });

  it('uses stored season/episode, or reads them from older ids', () => {
    expect(titleRefOf({ ...base, type: 'tv', tmdbId: 9, season: 2, episode: 5 })).toMatchObject({
      season: 2,
      episode: 5,
    });
    expect(titleRefOf({ ...base, id: 'tv-9-s1e3-en', type: 'tv', tmdbId: 9 })).toMatchObject({ season: 1, episode: 3 });
  });

  it('returns null for imports, the demo and broken TV items', () => {
    expect(titleRefOf({ ...base, source: 'import' })).toBeNull();
    expect(titleRefOf({ ...base, id: 'tv-9', type: 'tv', tmdbId: 9 })).toBeNull();
  });
});
