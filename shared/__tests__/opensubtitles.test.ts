import { buildSearchParams, downloadSubtitle, mapSearchResults, searchSubtitles } from '../opensubtitles';

const json = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) } as Response);

describe('opensubtitles client (server side)', () => {
  const fetchMock = jest.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  it('builds sorted, lowercase params for movies and episodes', () => {
    expect(buildSearchParams({ type: 'movie', tmdbId: 438631, languages: ['EN', 'es'] })).toBe(
      'languages=en%2Ces&order_by=download_count&tmdb_id=438631',
    );
    expect(buildSearchParams({ type: 'tv', tmdbId: 1399, languages: ['en'], season: 2, episode: 5 })).toBe(
      'episode_number=5&languages=en&order_by=download_count&parent_tmdb_id=1399&season_number=2',
    );
  });

  it('maps results, skipping entries without files, most downloaded first', () => {
    const res = mapSearchResults({
      data: [
        {
          attributes: { release: 'A', language: 'en', download_count: 5, files: [{ file_id: 1, file_name: 'a.srt' }] },
        },
        { attributes: { release: 'NoFile', files: [] } },
        {
          attributes: {
            release: 'B',
            language: 'en',
            download_count: 50,
            hearing_impaired: true,
            from_trusted: true,
            fps: 23.976,
            files: [{ file_id: 2 }],
          },
        },
      ],
    });
    expect(res.map((r) => r.fileId)).toEqual([2, 1]);
    expect(res[0]).toMatchObject({ release: 'B', hearingImpaired: true, trusted: true, fps: 23.976 });
  });

  it('searches with the API key and user agent but no user token', async () => {
    fetchMock.mockReturnValue(json({ data: [] }));
    await searchSubtitles({ type: 'movie', tmdbId: 1, languages: ['en'] }, { apiKey: 'key-123', userToken: 't' });
    const headers = fetchMock.mock.calls[0][1].headers;
    expect(headers['Api-Key']).toBe('key-123');
    expect(headers['User-Agent']).toMatch(/^PureSubs/);
    expect(headers.Authorization).toBeUndefined();
  });

  it('downloads in two steps with the account token', async () => {
    fetchMock
      .mockReturnValueOnce(json({ link: 'https://dl.example/x.srt', file_name: 'x.srt' }))
      .mockReturnValueOnce(
        Promise.resolve({
          ok: true,
          status: 200,
          text: () => Promise.resolve('1\n00:00:01,000 --> 00:00:02,000\nHi\n'),
        } as Response),
      );
    const res = await downloadSubtitle(42, { apiKey: 'k', userToken: 'user-token' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/download$/);
    expect(JSON.parse(init.body)).toEqual({ file_id: 42, sub_format: 'srt' });
    expect(init.headers.Authorization).toBe('Bearer user-token');
    expect(fetchMock.mock.calls[1][0]).toBe('https://dl.example/x.srt');
    expect(res).toEqual({ content: expect.stringContaining('Hi'), fileName: 'x.srt' });
  });

  it('keeps the HTTP status on errors', async () => {
    fetchMock.mockReturnValue(json({}, 406));
    await expect(downloadSubtitle(1, { apiKey: 'k' })).rejects.toMatchObject({ status: 406 });
  });
});
