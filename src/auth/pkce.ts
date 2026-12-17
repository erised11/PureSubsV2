import * as Crypto from 'expo-crypto';

export function base64Url(b64: string): string {
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomString(bytes: number): string {
  const raw = Crypto.getRandomBytes(bytes);
  return base64Url(btoa(String.fromCharCode(...raw)));
}

/** PKCE verifier/challenge pair plus a random `state` for the OAuth redirect. */
export async function createPkce(): Promise<{ verifier: string; challenge: string; state: string }> {
  const verifier = randomString(32);
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return { verifier, challenge: base64Url(digest), state: randomString(16) };
}
