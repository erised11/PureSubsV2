import { AdminDeleteUserCommand } from '@aws-sdk/client-cognito-identity-provider';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import { cognito } from './aws';
import { requireEnv } from './env';

export interface TokenUser {
  /** Stable user id (UUID). Also the RevenueCat app user id. */
  sub: string;
  /** Cognito username (e.g. "Google_1234" for federated users); needed for admin calls. */
  username: string;
}

let verifier: { verify: (token: string) => Promise<Record<string, unknown>> } | null = null;

/** Verify a Cognito access token issued to the app client. Throws if invalid or expired. */
export async function verifyAccessToken(token: string): Promise<TokenUser> {
  verifier ??= CognitoJwtVerifier.create({
    userPoolId: requireEnv('COGNITO_USER_POOL_ID'),
    clientId: requireEnv('COGNITO_CLIENT_ID'),
    tokenUse: 'access',
  }) as unknown as typeof verifier;
  const payload = await verifier!.verify(token);
  return { sub: String(payload.sub), username: String(payload.username ?? payload.sub) };
}

export async function deleteCognitoUser(username: string): Promise<void> {
  await cognito.send(
    new AdminDeleteUserCommand({ UserPoolId: requireEnv('COGNITO_USER_POOL_ID'), Username: username }),
  );
}
