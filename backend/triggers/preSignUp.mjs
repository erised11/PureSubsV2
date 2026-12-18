// @ts-check
/* global console */
// Cognito "Pre sign-up" trigger: one email address = one PureSubs account, whatever the sign-in method.
// Deployed by Terraform (terraform/modules/cognito) as a single file: no build step, and the AWS SDK
// comes from the Lambda Node.js runtime.
//
// Cognito makes a separate user for each Google/Apple identity. To keep a single account (same `sub`,
// so the same Plus subscription, downloads and on-device data), every account has a native email user
// underneath, and each Google/Apple identity is linked to it the first time it signs in:
//
//   - The email user already exists (signed up with an email code, or another provider made it): link.
//   - It doesn't: create it (confirmed, passwordless in practice), then link. A later email-code
//     sign-in then finds the same account.
//
// Only verified emails are linked: Google must say email_verified, and the email user must be
// confirmed. An unconfirmed email user (someone typed the address but never entered the code) proved
// nothing and has never signed in, so it is replaced.
//
// Cognito quirk: after linking here, the very first Google/Apple sign-in returns "Already found an
// entry for username …". The app retries once automatically; from then on it signs straight in.

import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminLinkProviderForUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { randomBytes } from 'node:crypto';

const cognito = new CognitoIdentityProviderClient({});

/** Provider names as configured in the pool; the event's userName prefix may be lower case. */
const PROVIDERS = { google: 'Google', signinwithapple: 'SignInWithApple' };

/**
 * "google_1234" → { providerName: "Google", providerUserId: "1234" }.
 * @param {string} userName
 */
export function providerFromUserName(userName) {
  const i = userName.indexOf('_');
  const prefix = i > 0 ? userName.slice(0, i) : userName;
  return {
    providerName: PROVIDERS[/** @type {keyof typeof PROVIDERS} */ (prefix.toLowerCase())] ?? prefix,
    providerUserId: i > 0 ? userName.slice(i + 1) : '',
  };
}

/**
 * Whether this provider vouches for the email. Google sends email_verified; Apple only ever shares
 * verified addresses (and doesn't map the claim).
 * @param {string} providerName
 * @param {Record<string, string>} attrs
 */
function emailVerified(providerName, attrs) {
  if (providerName === 'Google') return attrs.email_verified === 'true';
  return attrs.email_verified !== 'false';
}

/** A password nobody knows: the app never uses passwords, but the email user needs one to be confirmed. */
function unusablePassword() {
  return `${randomBytes(24).toString('base64url')}Aa1!`;
}

/**
 * @param {string} userPoolId
 * @param {string} email
 */
async function nativeUsersByEmail(userPoolId, email) {
  const r = await cognito.send(new ListUsersCommand({ UserPoolId: userPoolId, Filter: `email = "${email}"` }));
  return (r.Users ?? []).filter((u) => u.UserStatus !== 'EXTERNAL_PROVIDER');
}

/**
 * The email user to link to, creating (or repairing) it when needed. Returns its username.
 * @param {string} userPoolId
 * @param {string} email
 */
async function emailAccount(userPoolId, email) {
  const users = await nativeUsersByEmail(userPoolId, email);
  for (const u of users) {
    if (u.UserStatus === 'UNCONFIRMED' && u.Username) {
      await cognito.send(new AdminDeleteUserCommand({ UserPoolId: userPoolId, Username: u.Username }));
    }
  }
  let user = users.find((u) => u.UserStatus !== 'UNCONFIRMED');
  if (!user) {
    const created = await cognito.send(
      new AdminCreateUserCommand({
        UserPoolId: userPoolId,
        Username: email,
        UserAttributes: [
          { Name: 'email', Value: email },
          { Name: 'email_verified', Value: 'true' },
        ],
        MessageAction: 'SUPPRESS',
      }),
    );
    user = created.User;
  }
  const username = user?.Username ?? email;
  // New (or left half-made by an earlier failed attempt): confirm it so email codes work.
  if (!user || user.UserStatus === 'FORCE_CHANGE_PASSWORD') {
    await cognito.send(
      new AdminSetUserPasswordCommand({
        UserPoolId: userPoolId,
        Username: username,
        Password: unusablePassword(),
        Permanent: true,
      }),
    );
  }
  return username;
}

/**
 * @param {import('./preSignUp.d.mts').PreSignUpEvent} event
 * @returns {Promise<import('./preSignUp.d.mts').PreSignUpEvent>}
 */
export const handler = async (event) => {
  if (event.triggerSource !== 'PreSignUp_ExternalProvider') return event;

  // Federated users don't confirm anything themselves.
  event.response.autoConfirmUser = true;
  event.response.autoVerifyEmail = true;

  const attrs = event.request.userAttributes ?? {};
  const email = attrs.email?.trim().toLowerCase();
  const { providerName, providerUserId } = providerFromUserName(event.userName);
  // No usable email (or one that can't go in a ListUsers filter): a separate account is the safe outcome.
  if (!email || /["\\]/.test(email) || !providerUserId || !emailVerified(providerName, attrs)) return event;

  const destination = await emailAccount(event.userPoolId, email);
  await cognito.send(
    new AdminLinkProviderForUserCommand({
      UserPoolId: event.userPoolId,
      DestinationUser: { ProviderName: 'Cognito', ProviderAttributeValue: destination },
      SourceUser: {
        ProviderName: providerName,
        ProviderAttributeName: 'Cognito_Subject',
        ProviderAttributeValue: providerUserId,
      },
    }),
  );
  console.log(JSON.stringify({ msg: 'linked', provider: providerName, destination }));
  return event;
};
