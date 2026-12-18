import {
  authorizeUrl,
  decodeJwt,
  isLinkedOnFirstSignIn,
  refreshTokens,
  startEmailSignIn,
  verifyEmailCode,
} from '../cognito';

type Call = { target: string; body: Record<string, unknown> };

function fakeCognito(handlers: Record<string, (body: Record<string, unknown>) => [number, unknown]>) {
  const calls: Call[] = [];
  global.fetch = jest.fn(async (_url: string, init: RequestInit) => {
    const target = String((init.headers as Record<string, string>)['X-Amz-Target'])
      .split('.')
      .pop()!;
    const body = JSON.parse(String(init.body));
    calls.push({ target, body });
    const [status, json] = handlers[target]?.(body) ?? [500, { __type: 'Unhandled' }];
    return { ok: status < 400, status, json: async () => json } as Response;
  }) as unknown as typeof fetch;
  return calls;
}

const AUTH = { AccessToken: 'a', IdToken: 'i', RefreshToken: 'r', ExpiresIn: 3600 };

beforeEach(() => {
  process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID = 'client-1';
  process.env.EXPO_PUBLIC_COGNITO_DOMAIN = 'puresubs.auth.us-east-1.amazoncognito.com';
});

describe('email sign-in', () => {
  it('signs up new emails without a password and signs them in after the code', async () => {
    const calls = fakeCognito({
      SignUp: () => [200, { Session: 's1', UserConfirmed: false }],
      ConfirmSignUp: () => [200, { Session: 's2' }],
      InitiateAuth: () => [200, { AuthenticationResult: AUTH }],
    });
    const step = await startEmailSignIn('  New@Example.com ');
    expect(step).toEqual({ kind: 'confirm_signup', email: 'new@example.com', session: 's1' });
    expect(calls[0].body).toEqual({
      ClientId: 'client-1',
      Username: 'new@example.com',
      UserAttributes: [{ Name: 'email', Value: 'new@example.com' }],
    });

    const tokens = await verifyEmailCode(step, '123 456');
    expect(tokens).toMatchObject({ accessToken: 'a', refreshToken: 'r' });
    expect(calls[1].body).toMatchObject({ ConfirmationCode: '123456', Session: 's1' });
    expect(calls[2].body).toMatchObject({
      AuthFlow: 'USER_AUTH',
      Session: 's2',
      AuthParameters: { USERNAME: 'new@example.com' },
    });
  });

  it('sends existing users a sign-in code', async () => {
    const calls = fakeCognito({
      SignUp: () => [400, { __type: 'UsernameExistsException' }],
      InitiateAuth: () => [200, { ChallengeName: 'EMAIL_OTP', Session: 'otp' }],
      RespondToAuthChallenge: () => [200, { AuthenticationResult: AUTH }],
    });
    const step = await startEmailSignIn('old@example.com');
    expect(step).toEqual({ kind: 'email_otp', email: 'old@example.com', session: 'otp' });
    expect(calls[1].body.AuthParameters).toEqual({ USERNAME: 'old@example.com', PREFERRED_CHALLENGE: 'EMAIL_OTP' });

    await verifyEmailCode(step, '12345678');
    expect(calls[2].body).toMatchObject({
      ChallengeName: 'EMAIL_OTP',
      Session: 'otp',
      ChallengeResponses: { USERNAME: 'old@example.com', EMAIL_OTP_CODE: '12345678' },
    });
  });

  it('picks email codes when Cognito asks which method to use', async () => {
    fakeCognito({
      SignUp: () => [400, { __type: 'UsernameExistsException' }],
      InitiateAuth: () => [200, { ChallengeName: 'SELECT_CHALLENGE', Session: 'sel' }],
      RespondToAuthChallenge: (b) => [
        200,
        b.ChallengeResponses && (b.ChallengeResponses as Record<string, string>).ANSWER === 'EMAIL_OTP'
          ? { ChallengeName: 'EMAIL_OTP', Session: 'otp' }
          : {},
      ],
    });
    expect(await startEmailSignIn('old@example.com')).toMatchObject({ kind: 'email_otp', session: 'otp' });
  });

  it('resends the confirmation code to users who never finished signing up', async () => {
    const calls = fakeCognito({
      SignUp: () => [400, { __type: 'com.amazonaws#UsernameExistsException' }],
      InitiateAuth: () => [400, { __type: 'UserNotConfirmedException' }],
      ResendConfirmationCode: () => [200, {}],
    });
    expect(await startEmailSignIn('half@example.com')).toEqual({ kind: 'confirm_signup', email: 'half@example.com' });
    expect(calls.map((c) => c.target)).toEqual(['SignUp', 'InitiateAuth', 'ResendConfirmationCode']);
  });

  it('shows a friendly message for a wrong code', async () => {
    fakeCognito({ RespondToAuthChallenge: () => [400, { __type: 'CodeMismatchException', message: 'raw' }] });
    await expect(verifyEmailCode({ kind: 'email_otp', email: 'a@b.co', session: 's' }, '1')).rejects.toMatchObject({
      code: 'CodeMismatchException',
      message: expect.stringMatching(/isn’t right/),
    });
  });
});

describe('tokens', () => {
  it('keeps the refresh token when refreshing', async () => {
    fakeCognito({ InitiateAuth: () => [200, { AuthenticationResult: { ...AUTH, RefreshToken: undefined } }] });
    const t = await refreshTokens('keep-me');
    expect(t.refreshToken).toBe('keep-me');
    expect(t.expiresAt).toBeGreaterThan(Date.now());
  });

  it('decodes JWT claims', () => {
    const payload = Buffer.from(JSON.stringify({ sub: 'u-1', email: 'é@x.co' })).toString('base64url');
    expect(decodeJwt(`h.${payload}.sig`)).toEqual({ sub: 'u-1', email: 'é@x.co' });
    expect(decodeJwt('garbage')).toEqual({});
  });

  it('builds a PKCE authorize URL for a provider', () => {
    const url = new URL(
      authorizeUrl({ provider: 'Google', redirectUri: 'puresubs://auth', state: 'st', codeChallenge: 'ch' }),
    );
    expect(url.host).toBe('puresubs.auth.us-east-1.amazoncognito.com');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      identity_provider: 'Google',
      redirect_uri: 'puresubs://auth',
      code_challenge: 'ch',
      code_challenge_method: 'S256',
      response_type: 'code',
      client_id: 'client-1',
    });
  });
});

describe('providerEnabled', () => {
  it('reads Cognito’s redirect: an error page means the provider is off', async () => {
    const { providerEnabled } = jest.requireActual<typeof import('../cognito')>('../cognito');
    global.fetch = jest.fn(async (url: string) => ({
      url: url.includes('identity_provider=Google')
        ? 'https://x.amazoncognito.com/login?errorMessage=Login+option+is+not+available'
        : 'https://appleid.apple.com/auth/authorize?client_id=svc',
    })) as unknown as typeof fetch;
    await expect(providerEnabled('Google')).resolves.toBe(false);
    await expect(providerEnabled('SignInWithApple')).resolves.toBe(true);
  });
});

describe('isLinkedOnFirstSignIn', () => {
  it('spots the error Cognito returns right after linking an identity', () => {
    expect(isLinkedOnFirstSignIn('Already found an entry for username google_1234 ')).toBe(true);
    expect(isLinkedOnFirstSignIn('Already+found+an+entry+for+username+SignInWithApple_001')).toBe(true);
    expect(isLinkedOnFirstSignIn('User cancelled login')).toBe(false);
    expect(isLinkedOnFirstSignIn(undefined)).toBe(false);
  });
});
