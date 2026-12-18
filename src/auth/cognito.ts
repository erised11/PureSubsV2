// Minimal Cognito user pool client for a public app client (no secret, no AWS SDK needed).
// Email: passwordless one-time codes (USER_AUTH + EMAIL_OTP). Google/Apple: hosted OAuth with PKCE.
// API: https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/

export interface CognitoConfig {
  region: string;
  clientId: string;
  /** Hosted domain, e.g. puresubs.auth.us-east-1.amazoncognito.com (needed for Google/Apple only). */
  domain: string | null;
}

export function cognitoConfig(): CognitoConfig | null {
  const clientId = process.env.EXPO_PUBLIC_COGNITO_CLIENT_ID;
  if (!clientId) return null;
  return {
    region: process.env.EXPO_PUBLIC_COGNITO_REGION || 'us-east-1',
    clientId,
    domain: process.env.EXPO_PUBLIC_COGNITO_DOMAIN || null,
  };
}

export interface Tokens {
  accessToken: string;
  idToken: string;
  refreshToken: string;
  /** Epoch ms when the access token expires. */
  expiresAt: number;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public code: string,
  ) {
    super(message);
  }
}

const FRIENDLY: Record<string, string> = {
  CodeMismatchException: 'That code isn’t right. Check the email and try again.',
  ExpiredCodeException: 'That code has expired. Request a new one.',
  NotAuthorizedException: 'That code didn’t work. Request a new one.',
  TooManyRequestsException: 'Too many attempts. Wait a minute and try again.',
  LimitExceededException: 'Too many attempts. Wait a minute and try again.',
  InvalidParameterException: 'Please enter a valid email address.',
};

function requireConfig(): CognitoConfig {
  const c = cognitoConfig();
  if (!c) throw new AuthError('Accounts aren’t set up in this build.', 'NotConfigured');
  return c;
}

async function call<T>(action: string, body: Record<string, unknown>): Promise<T> {
  const { region } = requireConfig();
  const res = await fetch(`https://cognito-idp.${region}.amazonaws.com/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-amz-json-1.1',
      'X-Amz-Target': `AWSCognitoIdentityProviderService.${action}`,
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const code = String(json.__type ?? 'UnknownError')
      .split('#')
      .pop()!;
    throw new AuthError(FRIENDLY[code] ?? String(json.message ?? 'Sign-in failed. Please try again.'), code);
  }
  return json as T;
}

interface AuthResult {
  AccessToken: string;
  IdToken: string;
  RefreshToken?: string;
  ExpiresIn: number;
}

function toTokens(r: AuthResult, previousRefresh?: string, now = Date.now()): Tokens {
  return {
    accessToken: r.AccessToken,
    idToken: r.IdToken,
    refreshToken: r.RefreshToken ?? previousRefresh ?? '',
    expiresAt: now + r.ExpiresIn * 1000,
  };
}

// ── Email codes ─────────────────────────────────────────────────────────────

/** Where the email flow is: waiting for a sign-up confirmation code, or a sign-in code. */
export interface EmailStep {
  kind: 'confirm_signup' | 'email_otp';
  email: string;
  session?: string;
}

interface ChallengeResponse {
  ChallengeName?: string;
  Session?: string;
  AuthenticationResult?: AuthResult;
}

async function startEmailOtp(email: string): Promise<EmailStep> {
  const { clientId } = requireConfig();
  let r = await call<ChallengeResponse>('InitiateAuth', {
    AuthFlow: 'USER_AUTH',
    ClientId: clientId,
    AuthParameters: { USERNAME: email, PREFERRED_CHALLENGE: 'EMAIL_OTP' },
  });
  if (r.ChallengeName === 'SELECT_CHALLENGE') {
    r = await call<ChallengeResponse>('RespondToAuthChallenge', {
      ClientId: clientId,
      ChallengeName: 'SELECT_CHALLENGE',
      Session: r.Session,
      ChallengeResponses: { USERNAME: email, ANSWER: 'EMAIL_OTP' },
    });
  }
  return { kind: 'email_otp', email, session: r.Session };
}

/**
 * Send a code to this email. New addresses get an account (no password) and a confirmation code;
 * existing ones get a sign-in code. Either way the user just types the code from the email.
 */
export async function startEmailSignIn(rawEmail: string): Promise<EmailStep> {
  const email = rawEmail.trim().toLowerCase();
  const { clientId } = requireConfig();
  try {
    const r = await call<{ Session?: string }>('SignUp', {
      ClientId: clientId,
      Username: email,
      UserAttributes: [{ Name: 'email', Value: email }],
    });
    return { kind: 'confirm_signup', email, session: r.Session };
  } catch (e) {
    if (!(e instanceof AuthError) || e.code !== 'UsernameExistsException') throw e;
  }
  try {
    return await startEmailOtp(email);
  } catch (e) {
    // Signed up before but never entered the code: send a fresh confirmation code.
    if (!(e instanceof AuthError) || e.code !== 'UserNotConfirmedException') throw e;
    await call('ResendConfirmationCode', { ClientId: clientId, Username: email });
    return { kind: 'confirm_signup', email };
  }
}

/** Submit the emailed code. Returns tokens, or the next step if Cognito needs one more code. */
export async function verifyEmailCode(step: EmailStep, code: string): Promise<Tokens | EmailStep> {
  const { clientId } = requireConfig();
  const trimmed = code.replace(/\s+/g, '');
  if (step.kind === 'confirm_signup') {
    const r = await call<{ Session?: string }>('ConfirmSignUp', {
      ClientId: clientId,
      Username: step.email,
      ConfirmationCode: trimmed,
      Session: step.session,
    });
    if (!r.Session) return startEmailOtp(step.email);
    // The confirmation session signs the new user straight in.
    const auth = await call<ChallengeResponse>('InitiateAuth', {
      AuthFlow: 'USER_AUTH',
      ClientId: clientId,
      Session: r.Session,
      AuthParameters: { USERNAME: step.email },
    });
    if (!auth.AuthenticationResult) return startEmailOtp(step.email);
    return toTokens(auth.AuthenticationResult);
  }
  const r = await call<ChallengeResponse>('RespondToAuthChallenge', {
    ClientId: clientId,
    ChallengeName: 'EMAIL_OTP',
    Session: step.session,
    ChallengeResponses: { USERNAME: step.email, EMAIL_OTP_CODE: trimmed },
  });
  if (!r.AuthenticationResult) throw new AuthError('That code didn’t work. Request a new one.', 'NoResult');
  return toTokens(r.AuthenticationResult);
}

// ── Tokens ──────────────────────────────────────────────────────────────────

export async function refreshTokens(refreshToken: string): Promise<Tokens> {
  const { clientId } = requireConfig();
  const r = await call<{ AuthenticationResult: AuthResult }>('InitiateAuth', {
    AuthFlow: 'REFRESH_TOKEN_AUTH',
    ClientId: clientId,
    AuthParameters: { REFRESH_TOKEN: refreshToken },
  });
  return toTokens(r.AuthenticationResult, refreshToken);
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  const { clientId } = requireConfig();
  await call('RevokeToken', { ClientId: clientId, Token: refreshToken });
}

/** Read a JWT's claims (no verification: the backend verifies; the app only needs sub/email). */
export function decodeJwt(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) return {};
  const b64 = part
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(part.length / 4) * 4, '=');
  try {
    const bin = atob(b64);
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return {};
  }
}

// ── Google / Apple (hosted OAuth, authorization code + PKCE) ────────────────

export type SocialProvider = 'Google' | 'SignInWithApple';
/** In the order the sign-in screen shows them. */
export const SOCIAL_PROVIDERS: readonly SocialProvider[] = ['SignInWithApple', 'Google'];

/** Start checking which providers are switched on (cached), so the sign-in screen has the answer. */
export function prefetchProviders(): void {
  for (const p of SOCIAL_PROVIDERS) providerEnabled(p).catch(() => {});
}

export function socialSignInAvailable(): boolean {
  return !!cognitoConfig()?.domain;
}

const providerChecks = new Map<SocialProvider, Promise<boolean>>();

/**
 * Whether Google/Apple is switched on for this app in Cognito. When it isn't, Cognito's hosted page
 * shows "Login option is not available" instead of coming back to the app, so ask first: an
 * unavailable provider redirects to /login with an `errorMessage`, a working one to Google/Apple.
 * A network failure counts as available (the real attempt will explain).
 */
export function providerEnabled(provider: SocialProvider): Promise<boolean> {
  if (!socialSignInAvailable()) return Promise.resolve(false);
  let check = providerChecks.get(provider);
  if (!check) {
    const url = authorizeUrl({ provider, redirectUri: 'puresubs://auth', state: 'probe', codeChallenge: 'probe' });
    check = fetch(url, { method: 'GET' })
      .then((res) => !/errorMessage=|\/error\b/i.test(res.url))
      .catch(() => true);
    providerChecks.set(provider, check);
  }
  return check;
}

/**
 * The pre sign-up trigger links a new Google/Apple identity to the existing account for that email.
 * Cognito then fails that one first sign-in with "Already found an entry for username …"; trying
 * again signs straight into the linked account.
 */
export function isLinkedOnFirstSignIn(errorDescription: unknown): boolean {
  return typeof errorDescription === 'string' && /already[\s+]found[\s+]an[\s+]entry/i.test(errorDescription);
}

export function authorizeUrl(p: {
  provider: SocialProvider;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const { domain, clientId } = requireConfig();
  const q = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: p.redirectUri,
    identity_provider: p.provider,
    scope: 'openid email profile',
    state: p.state,
    code_challenge: p.codeChallenge,
    code_challenge_method: 'S256',
  });
  return `https://${domain}/oauth2/authorize?${q.toString()}`;
}

export async function exchangeCode(code: string, codeVerifier: string, redirectUri: string): Promise<Tokens> {
  const { domain, clientId } = requireConfig();
  const res = await fetch(`https://${domain}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }).toString(),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, string | number>;
  if (!res.ok) throw new AuthError('Sign-in failed. Please try again.', String(json.error ?? 'token_error'));
  return toTokens({
    AccessToken: String(json.access_token),
    IdToken: String(json.id_token),
    RefreshToken: String(json.refresh_token),
    ExpiresIn: Number(json.expires_in),
  });
}
