import * as Linking from 'expo-linking';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { create } from 'zustand';
import {
  AuthError,
  authorizeUrl,
  decodeJwt,
  exchangeCode,
  refreshTokens,
  revokeRefreshToken,
  type SocialProvider,
  type Tokens,
} from '../auth/cognito';
import { createPkce } from '../auth/pkce';
import { forget, identify } from '../billing/purchases';

// Tokens live in the iOS Keychain (SecureStore), one key each to stay under per-item size warnings.
const KEYS = { access: 'auth.access', id: 'auth.id', refresh: 'auth.refresh', exp: 'auth.exp' } as const;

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
  signInWithProvider: (p: SocialProvider) => Promise<boolean>;
  /** A fresh access token, refreshed if it's about to expire; null when signed out. */
  getAccessToken: () => Promise<string | null>;
  signOut: (opts?: { revoke?: boolean }) => Promise<void>;
}

function userFrom(t: Tokens): AuthUser {
  const claims = decodeJwt(t.idToken);
  return { id: String(claims.sub ?? ''), email: (claims.email as string | undefined) ?? null };
}

async function persist(t: Tokens) {
  await Promise.all([
    SecureStore.setItemAsync(KEYS.access, t.accessToken),
    SecureStore.setItemAsync(KEYS.id, t.idToken),
    SecureStore.setItemAsync(KEYS.refresh, t.refreshToken),
    SecureStore.setItemAsync(KEYS.exp, String(t.expiresAt)),
  ]);
}

async function clear() {
  await Promise.all(Object.values(KEYS).map((k) => SecureStore.deleteItemAsync(k)));
}

let refreshing: Promise<Tokens | null> | null = null;

export const useAuthStore = create<AuthStore>()((set, get) => ({
  status: 'loading',
  user: null,
  tokens: null,

  load: async () => {
    const [accessToken, idToken, refreshToken, exp] = await Promise.all([
      SecureStore.getItemAsync(KEYS.access),
      SecureStore.getItemAsync(KEYS.id),
      SecureStore.getItemAsync(KEYS.refresh),
      SecureStore.getItemAsync(KEYS.exp),
    ]);
    if (!accessToken || !idToken || !refreshToken) {
      set({ status: 'signedOut', user: null, tokens: null });
      return;
    }
    const tokens: Tokens = { accessToken, idToken, refreshToken, expiresAt: Number(exp) || 0 };
    const user = userFrom(tokens);
    set({ status: 'signedIn', user, tokens });
    identify(user.id).catch(() => {});
  },

  signInWithTokens: async (tokens) => {
    await persist(tokens);
    const user = userFrom(tokens);
    set({ status: 'signedIn', user, tokens });
    // Ties App Store purchases to this account so the server learns about them via webhook.
    await identify(user.id).catch(() => {});
  },

  signInWithProvider: async (provider) => {
    const redirectUri = Linking.createURL('auth');
    const { verifier, challenge, state } = await createPkce();
    const url = authorizeUrl({ provider, redirectUri, state, codeChallenge: challenge });
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
    if (result.type !== 'success') return false;
    const params = Linking.parse(result.url).queryParams ?? {};
    if (params.error)
      throw new AuthError(String(params.error_description ?? 'Sign-in was cancelled.'), String(params.error));
    if (params.state !== state || typeof params.code !== 'string') {
      throw new AuthError('Sign-in failed. Please try again.', 'state_mismatch');
    }
    await get().signInWithTokens(await exchangeCode(params.code, verifier, redirectUri));
    return true;
  },

  getAccessToken: async () => {
    const { tokens } = get();
    if (!tokens) return null;
    if (tokens.expiresAt - 60_000 > Date.now()) return tokens.accessToken;
    refreshing ??= refreshTokens(tokens.refreshToken)
      .then(async (fresh) => {
        await persist(fresh);
        set({ tokens: fresh });
        return fresh;
      })
      .catch(async (e) => {
        // Refresh token revoked or expired: the user has to sign in again.
        if (e instanceof AuthError && e.code === 'NotAuthorizedException') await get().signOut({ revoke: false });
        return null;
      })
      .finally(() => {
        refreshing = null;
      });
    return (await refreshing)?.accessToken ?? null;
  },

  signOut: async ({ revoke = true } = {}) => {
    const refresh = get().tokens?.refreshToken;
    set({ status: 'signedOut', user: null, tokens: null });
    await clear();
    if (revoke && refresh) revokeRefreshToken(refresh).catch(() => {});
    await forget().catch(() => {});
  },
}));
