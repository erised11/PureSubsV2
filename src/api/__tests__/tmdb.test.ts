import { imageUrl, mapSummary, popularInLanguage, searchTitles, titleDetails, tmdbLanguage, trending } from '../tmdb';

const ok = (body: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) } as Response);

describe('tmdb client', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    process.env.EXPO_PUBLIC_TMDB_TOKEN = 'test-token';
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('sends the bearer token and maps trending results', async () => {
    fetchMock.mockReturnValue(
      ok({
        results: [{ id: 1, title: 'Dune', release_date: '2021-10-22', poster_path: '/p.jpg', vote_average: 7.84 }],
      }),
    );
    const res = await trending('movie');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.themoviedb.org/3/trending/movie/week');
    expect(init.headers.Authorization).toBe('Bearer test-token');
    expect(res).toEqual([
      expect.objectContaining({ id: 1, type: 'movie', title: 'Dune', year: '2021', posterPath: '/p.jpg', rating: 7.8 }),
    ]);
  });

  it('search drops people and encodes the query', async () => {
    fetchMock.mockReturnValue(
      ok({
        results: [
          { id: 1, media_type: 'tv', name: 'Shogun', first_air_date: '2024-02-27' },
          { id: 2, media_type: 'person', name: 'Somebody' },
        ],
      }),
    );
    const res = await searchTitles('shōgun & co');
    expect(fetchMock.mock.calls[0][0]).toContain('query=sh%C5%8Dgun+%26+co');
    expect(res.map((r) => [r.type, r.title, r.year])).toEqual([['tv', 'Shogun', '2024']]);
  });

  it('does not call the API for an empty search', async () => {
    expect(await searchTitles('   ')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps tv details, skipping season 0 specials', async () => {
    fetchMock.mockReturnValue(
      ok({
        id: 9,
        name: 'Show',
        first_air_date: '2020-01-01',
        episode_run_time: [42],
        genres: [{ name: 'Drama' }],
        external_ids: { imdb_id: 'tt123' },
        original_language: 'ko',
        seasons: [
          { season_number: 0, name: 'Specials', episode_count: 2 },
          { season_number: 1, name: 'Season 1', episode_count: 8 },
        ],
      }),
    );
    const d = await titleDetails('tv', 9);
    expect(d).toMatchObject({ runtimeMin: 42, genres: ['Drama'], imdbId: 'tt123', originalLanguage: 'ko' });
    expect(d.seasons).toEqual([{ number: 1, name: 'Season 1', episodeCount: 8 }]);
  });

  it('finds popular titles originally in a language', async () => {
    fetchMock.mockReturnValue(ok({ results: [{ id: 5, title: 'Roma', release_date: '2018-08-30' }] }));
    const res = await popularInLanguage('movie', 'pt-BR');
    const url = new URL(fetchMock.mock.calls[0][0]);
    expect(url.pathname).toBe('/3/discover/movie');
    expect(url.searchParams.get('with_original_language')).toBe('pt');
    expect(url.searchParams.get('sort_by')).toBe('popularity.desc');
    expect(res).toEqual([expect.objectContaining({ id: 5, type: 'movie', title: 'Roma' })]);
    expect(tmdbLanguage('zh-cn')).toBe('zh');
    expect(tmdbLanguage('es')).toBe('es');
  });

  it('throws a helpful error on HTTP failure', async () => {
    fetchMock.mockReturnValue(Promise.resolve({ ok: false, status: 401 } as Response));
    await expect(trending('tv')).rejects.toThrow('TMDB request failed (401)');
  });

  it('helpers', () => {
    expect(imageUrl(null)).toBeNull();
    expect(imageUrl('/a.jpg', 'w780')).toBe('https://image.tmdb.org/t/p/w780/a.jpg');
    expect(mapSummary({ id: 3, media_type: 'person' })).toBeNull();
  });
});
