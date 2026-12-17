import { decideDownload, FREE_TITLES_PER_MONTH, isActive, monthKey, nextMonthStartUtc, titleKey } from '../plan';

describe('plan rules', () => {
  it('keys movies by id and TV by episode', () => {
    expect(titleKey({ type: 'movie', tmdbId: 7 })).toBe('movie:7');
    expect(titleKey({ type: 'tv', tmdbId: 9, season: 2, episode: 3 })).toBe('tv:9:s2e3');
  });

  it('uses UTC months', () => {
    const d = new Date('2026-12-31T23:30:00Z');
    expect(monthKey(d)).toBe('2026-12');
    expect(nextMonthStartUtc(d).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('has no free limit right now', () => {
    expect(FREE_TITLES_PER_MONTH).toBeNull();
    const many = Array.from({ length: 50 }, (_, i) => `movie:${i}`);
    expect(decideDownload(false, many, 'movie:999')).toEqual({
      allowed: true,
      consumesFreeTitle: false,
      remaining: Infinity,
    });
  });

  it('enforces a monthly limit when one is set', () => {
    expect(decideDownload(false, [], 'movie:1', 2)).toEqual({ allowed: true, consumesFreeTitle: true, remaining: 1 });
    expect(decideDownload(false, ['movie:1'], 'movie:2', 2)).toEqual({
      allowed: true,
      consumesFreeTitle: true,
      remaining: 0,
    });
    expect(decideDownload(false, ['movie:1', 'movie:2'], 'movie:3', 2).allowed).toBe(false);
  });

  it('lets free users re-download a title they already used', () => {
    expect(decideDownload(false, ['movie:1', 'movie:2'], 'movie:1', 2)).toEqual({
      allowed: true,
      consumesFreeTitle: false,
      remaining: 0,
    });
  });

  it('never limits Plus', () => {
    expect(decideDownload(true, ['a', 'b', 'c'], 'd', 2)).toMatchObject({ allowed: true, consumesFreeTitle: false });
  });

  it('checks expiry', () => {
    const now = new Date('2026-12-16T00:00:00Z');
    expect(isActive(undefined, now)).toBe(false);
    expect(isActive(null, now)).toBe(true);
    expect(isActive('2026-12-17T00:00:00Z', now)).toBe(true);
    expect(isActive('2026-12-15T00:00:00Z', now)).toBe(false);
  });
});
