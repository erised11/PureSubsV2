import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';
import {
  AuthError,
  authorizeUrl,
  decodeJwt,
  exchangeCode,
  isLinkedOnFirstSignIn,
  refreshTokens,
  revokeRefreshToken,
  type SocialProvider,
  type Tokens,
} from '../auth/cognito';
import { createPkce } from '../auth/pkce';
import { forget, identify } from '../billing/purchases';
import { activateAccount } from './accountScope';

// Tokens live in the iOS Keychain (SecureStore), one key each to stay under per-item size warnings.
const KEYS = { access: 'auth.access', id: 'auth.id', refresh: 'auth.refresh', exp: 'auth.exp' } as const;
/** Not a secret: pre-fills the sign-in screen so coming back is one tap plus the emailed code. */
const LAST_EMAIL_KEY = 'auth.lastEmail';
/**
 * Readable after the first unlock since boot, so a launch while the phone is locked (or in the
 * background) can still read the session instead of looking signed out.
 */
const KEYCHAIN = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

export async function getLastEmail(): Promise<string | null> {
  return SecureStore.getItemAsync(LAST_EMAIL_KEY, KEYCHAIN).catch(() => null);
}

export interface AuthUser {
  /** Cognito sub: our user id everywhere (backend, RevenueCat). */
  id: string;
  email: string | null;
}

interface AuthStore {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: AuthUser | null;
  tokens: Tokens | null;
  load: () => Promise<void>;
  signInWithTokens: (t: Tokens) => Promise<void>;
  /** False if the user backed out. `linkRetry` is internal: the automatic second try after linking. */
  signInWithProvider: (p: SocialProvider, linkRetry?: boolean) => Promise<boolean>;
  /**
   * A fresh access token, refreshed if it's about to expire (or always, with `forceRefresh`); null
   * when signed out. Throws AuthError 'Network' when the refresh can't reach Cognito: the session is
   * still good, so callers should report a connection problem, not ask the user to sign in.
   */
  getAccessToken: (opts?: { forceRefresh?: boolean }) => Promise<string | null>;
  signOut: (opts?: { revoke?: boolean }) => Promise<void>;
}

function userFrom(t: Tokens): AuthUser {
  const claims = decodeJwt(t.idToken);
  return { id: String(claims.sub ?? ''), email: (claims.email as string | undefined) ?? null };
}

async function persist(t: Tokens) {
  await Promise.all([
    SecureStore.setItemAsync(KEYS.access, t.accessToken, KEYCHAIN),
    SecureStore.setItemAsync(KEYS.id, t.idToken, KEYCHAIN),
    SecureStore.setItemAsync(KEYS.refresh, t.refreshToken, KEYCHAIN),
    SecureStore.setItemAsync(KEYS.exp, String(t.expiresAt), KEYCHAIN),
  ]);
  const email = userFrom(t).email;
  if (email) await SecureStore.setItemAsync(LAST_EMAIL_KEY, email, KEYCHAIN).catch(() => {});
}

async function clear() {
  await Promise.all(Object.values(KEYS).map((k) => SecureStore.deleteItemAsync(k)));
}

/**
 * Where Google/Apple sign-in returns to. Must match the app client's callback_urls in Terraform
 * exactly. Not Linking.createURL('auth'): in a development build that includes the dev server
 * (puresubs://192.168.x.x:8081/--/auth), which Cognito rejects with redirect_mismatch.
 */
export const OAUTH_REDIRECT_URI = 'puresubs://auth';

let refreshing: Promise<Tokens | null> | null = null;

export const useAuthStore = create<AuthStore>()((set, get) => ({
  status: 'loading',
  user: null,
  tokens: null,

  load: async () => {
    const [accessToken, idToken, refreshToken, exp] = await Promise.all([
      SecureStore.getItemAsync(KEYS.access, KEYCHAIN),
      SecureStore.getItemAsync(KEYS.id, KEYCHAIN),
      SecureStore.getItemAsync(KEYS.refresh, KEYCHAIN),
      SecureStore.getItemAsync(KEYS.exp, KEYCHAIN),
    ]).catch(() => [null, null, null, null] as const);
    if (!accessToken || !idToken || !refreshToken) {
      set({ status: 'signedOut', user: null, tokens: null });
      await activateAccount(null);
      return;
    }
    const tokens: Tokens = { accessToken, idToken, refreshToken, expiresAt: Number(exp) || 0 };
    const user = userFrom(tokens);
    set({ status: 'signedIn', user, tokens });
    await activateAccount(user.id);
    identify(user.id).catch(() => {});
    // Refresh now if the hour-long access token has lapsed, so the first download doesn't wait on it.
    // (The refresh token lasts a year; only a revoked one signs the user out.)
    get()
      .getAccessToken()
      .catch(() => {});
  },

  signInWithTokens: async (tokens) => {
    await persist(tokens);
    const user = userFrom(tokens);
    // Load this account's library, languages and favourites before the sign-in screen closes.
    await activateAccount(user.id);
    set({ status: 'signedIn', user, tokens });
    // Ties App Store purchases to this account so the server learns about them via webhook.
    await identify(user.id).catch(() => {});
  },

  signInWithProvider: async (provider, linkRetry = false) => {
    const redirectUri = OAUTH_REDIRECT_URI;
    const { verifier, challenge, state } = await createPkce();
    const url = authorizeUrl({ provider, redirectUri, state, codeChallenge: challenge });
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
    if (result.type !== 'success') return false;
    const params = Linking.parse(result.url).queryParams ?? {};
    // First Google/Apple sign-in for an email that already had an account: it was just linked, so
    // go round once more to land in that account.
    if (params.error && !linkRetry && isLinkedOnFirstSignIn(params.error_description)) {
      return get().signInWithProvider(provider, true);
    }
    if (params.error)
      throw new AuthError(String(params.error_description ?? 'Sign-in was cancelled.'), String(params.error));
    if (params.state !== state || typeof params.code !== 'string') {
      throw new AuthError('Sign-in failed. Please try again.', 'state_mismatch');
    }
    await get().signInWithTokens(await exchangeCode(params.code, verifier, redirectUri));
    return true;
  },

  getAccessToken: async ({ forceRefresh = false } = {}) => {
    const { tokens } = get();
    if (!tokens) return null;
    if (!forceRefresh && tokens.expiresAt - 60_000 > Date.now()) return tokens.accessToken;
    refreshing ??= refreshTokens(tokens.refreshToken)
      .then(async (fresh) => {
        await persist(fresh);
        set({ tokens: fresh });
        return fresh;
      })
      .catch(async (e) => {
        // Refresh token revoked or expired: the user has to sign in again.
        if (e instanceof AuthError && e.code === 'NotAuthorizedException') {
          await get().signOut({ revoke: false });
          return null;
        }
        // Offline or Cognito unreachable: stay signed in and try again next time.
        throw new AuthError('Can’t reach PureSubs. Check your connection.', 'Network');
      })
      .finally(() => {
        refreshing = null;
      });
    return (await refreshing)?.accessToken ?? null;
  },

  signOut: async ({ revoke = true } = {}) => {
    const refresh = get().tokens?.refreshToken;
    set({ status: 'signedOut', user: null, tokens: null });
    // The account's data stays on the phone for next time; the app goes back to a fresh guest space.
    await activateAccount(null);
    await clear().catch(() => {});
    if (revoke && refresh) revokeRefreshToken(refresh).catch(() => {});
    await forget().catch(() => {});
  },
}));
