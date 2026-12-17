// jest.mock calls are hoisted above these imports by babel-jest.
import { useAuthStore } from '../../store/authStore';
import { ApiError, downloadSubtitle, REQUEST_TIMEOUT_MS, searchSubtitles } from '../backend';

jest.mock('../../billing/purchases', () => ({ identify: jest.fn(async () => null), forget: jest.fn(async () => {}) }));
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

const fetchMock = jest.fn();
const reply = (status: number, body: unknown) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body } as Response);

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID = 'client-1';
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
  useAuthStore.setState({ status: 'signedOut', user: null, tokens: null });
});

const body = { fileId: 1, type: 'movie' as const, tmdbId: 2, language: 'en' };

it('searches without auth', async () => {
  fetchMock.mockReturnValue(reply(200, { data: [{ fileId: 1 }] }));
  const res = await searchSubtitles({ type: 'tv', tmdbId: 5, languages: ['en', 'es'], season: 1, episode: 2 });
  expect(res).toEqual([{ fileId: 1 }]);
  expect(fetchMock.mock.calls[0][0]).toBe(
    'http://api.test/subtitles?type=tv&tmdbId=5&languages=en%2Ces&season=1&episode=2',
  );
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
});

it('asks for sign-in before calling the server when signed out', async () => {
  await expect(downloadSubtitle(body)).rejects.toMatchObject({ code: 'sign_in_required' });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('sends the access token and maps quota errors', async () => {
  useAuthStore.setState({
    status: 'signedIn',
    tokens: { accessToken: 'tok', idToken: 'id', refreshToken: 'r', expiresAt: Date.now() + 3_600_000 },
  });
  fetchMock.mockReturnValue(reply(402, { error: 'quota_exceeded', limit: 2 }));
  const err = await downloadSubtitle(body).catch((e) => e);
  expect(err).toBeInstanceOf(ApiError);
  expect(err).toMatchObject({ code: 'quota_exceeded', status: 402, details: { limit: 2 } });
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
});

it('refreshes an expired access token first', async () => {
  useAuthStore.setState({
    status: 'signedIn',
    tokens: { accessToken: 'old', idToken: 'id', refreshToken: 'r', expiresAt: Date.now() - 1 },
  });
  fetchMock
    .mockReturnValueOnce(reply(200, { AuthenticationResult: { AccessToken: 'new', IdToken: 'id2', ExpiresIn: 3600 } }))
    .mockReturnValueOnce(reply(200, { content: 'x', fileName: 'f', plus: false, remaining: 1 }));
  await downloadSubtitle(body);
  expect(fetchMock.mock.calls[0][1].headers['X-Amz-Target']).toMatch(/InitiateAuth$/);
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer new');
  expect(useAuthStore.getState().tokens?.refreshToken).toBe('r');
});

it('signs out when the refresh token is no longer valid', async () => {
  useAuthStore.setState({
    status: 'signedIn',
    tokens: { accessToken: 'old', idToken: 'id', refreshToken: 'r', expiresAt: Date.now() - 1 },
  });
  fetchMock.mockReturnValue(reply(400, { __type: 'NotAuthorizedException' }));
  await expect(downloadSubtitle(body)).rejects.toMatchObject({ code: 'sign_in_required' });
  expect(useAuthStore.getState().status).toBe('signedOut');
});

it('gives up on a server that never answers', async () => {
  jest.useFakeTimers();
  try {
    // A fetch that only ends when aborted, like a request to a stopped server on the local network.
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))),
    );
    const result = searchSubtitles({ type: 'movie', tmdbId: 1, languages: ['en'] });
    const check = expect(result).rejects.toMatchObject({ code: 'network' });
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);
    await check;
  } finally {
    jest.useRealTimers();
  }
});

it('reports network failures', async () => {
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  await expect(searchSubtitles({ type: 'movie', tmdbId: 1, languages: ['en'] })).rejects.toMatchObject({
    code: 'network',
  });
});

it('stays signed in when the token refresh fails because the phone is offline', async () => {
  useAuthStore.setState({
    status: 'signedIn',
    tokens: { accessToken: 'old', idToken: 'id', refreshToken: 'r', expiresAt: Date.now() - 1 },
  });
  fetchMock.mockRejectedValue(new TypeError('Network request failed'));
  await expect(downloadSubtitle(body)).rejects.toMatchObject({ code: 'network' });
  expect(useAuthStore.getState().status).toBe('signedIn');
  expect(useAuthStore.getState().tokens?.refreshToken).toBe('r');
});

it('refreshes and retries once when the server turns the token down', async () => {
  useAuthStore.setState({
    status: 'signedIn',
    tokens: { accessToken: 'stale', idToken: 'id', refreshToken: 'r', expiresAt: Date.now() + 3_600_000 },
  });
  fetchMock
    .mockReturnValueOnce(reply(401, { error: 'sign_in_required' }))
    .mockReturnValueOnce(reply(200, { AuthenticationResult: { AccessToken: 'new', IdToken: 'id2', ExpiresIn: 3600 } }))
    .mockReturnValueOnce(reply(200, { content: 'x', fileName: 'f', plus: false, remaining: 1 }));
  await expect(downloadSubtitle(body)).resolves.toMatchObject({ content: 'x' });
  expect(fetchMock.mock.calls[2][1].headers.Authorization).toBe('Bearer new');
  expect(useAuthStore.getState().status).toBe('signedIn');
});

it('asks to sign in when the server still refuses after a refresh', async () => {
  useAuthStore.setState({
    status: 'signedIn',
    tokens: { accessToken: 'stale', idToken: 'id', refreshToken: 'r', expiresAt: Date.now() + 3_600_000 },
  });
  fetchMock
    .mockReturnValueOnce(reply(401, { error: 'sign_in_required' }))
    .mockReturnValueOnce(reply(200, { AuthenticationResult: { AccessToken: 'new', IdToken: 'id2', ExpiresIn: 3600 } }))
    .mockReturnValueOnce(reply(401, { error: 'sign_in_required' }));
  await expect(downloadSubtitle(body)).rejects.toMatchObject({ code: 'sign_in_required' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
