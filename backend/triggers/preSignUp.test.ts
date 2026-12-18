import {
  AdminCreateUserCommand,
  AdminDeleteUserCommand,
  AdminLinkProviderForUserCommand,
  AdminSetUserPasswordCommand,
  CognitoIdentityProviderClient,
  ListUsersCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { handler, providerFromUserName, type PreSignUpEvent } from './preSignUp.mjs';

const cognito = mockClient(CognitoIdentityProviderClient);
const POOL = 'us-east-1_pool';

function event(over: Partial<PreSignUpEvent> & { attrs?: Record<string, string> } = {}): PreSignUpEvent {
  const { attrs, ...rest } = over;
  return {
    triggerSource: 'PreSignUp_ExternalProvider',
    userPoolId: POOL,
    userName: 'google_111',
    request: { userAttributes: attrs ?? { email: 'Ann@Example.com', email_verified: 'true' } },
    response: {},
    ...rest,
  };
}

const linkInput = () => cognito.commandCalls(AdminLinkProviderForUserCommand)[0]?.args[0].input;

beforeEach(() => {
  cognito.reset();
  cognito.on(ListUsersCommand).resolves({ Users: [] });
  cognito.on(AdminCreateUserCommand).resolves({ User: { Username: 'new-uuid', UserStatus: 'FORCE_CHANGE_PASSWORD' } });
});

describe('providerFromUserName', () => {
  it('maps the prefix to the pool’s provider name', () => {
    expect(providerFromUserName('google_123')).toEqual({ providerName: 'Google', providerUserId: '123' });
    expect(providerFromUserName('SignInWithApple_001.abc.9')).toEqual({
      providerName: 'SignInWithApple',
      providerUserId: '001.abc.9',
    });
  });
});

describe('pre sign-up trigger', () => {
  it('links a Google sign-in to the existing email account', async () => {
    cognito.on(ListUsersCommand).resolves({
      Users: [
        { Username: 'email-uuid', UserStatus: 'CONFIRMED' },
        { Username: 'signinwithapple_9', UserStatus: 'EXTERNAL_PROVIDER' },
      ],
    });
    const out = await handler(event());
    expect(cognito.commandCalls(ListUsersCommand)[0].args[0].input.Filter).toBe('email = "ann@example.com"');
    expect(linkInput()).toEqual({
      UserPoolId: POOL,
      DestinationUser: { ProviderName: 'Cognito', ProviderAttributeValue: 'email-uuid' },
      SourceUser: { ProviderName: 'Google', ProviderAttributeName: 'Cognito_Subject', ProviderAttributeValue: '111' },
    });
    expect(cognito.commandCalls(AdminCreateUserCommand)).toHaveLength(0);
    expect(out.response).toEqual({ autoConfirmUser: true, autoVerifyEmail: true });
  });

  it('creates a confirmed email account for a first-time Apple sign-in and links to it', async () => {
    await handler(event({ userName: 'signinwithapple_001.x', attrs: { email: 'a@b.co' } }));
    const create = cognito.commandCalls(AdminCreateUserCommand)[0].args[0].input;
    expect(create).toMatchObject({ Username: 'a@b.co', MessageAction: 'SUPPRESS' });
    expect(create.UserAttributes).toContainEqual({ Name: 'email_verified', Value: 'true' });
    const pw = cognito.commandCalls(AdminSetUserPasswordCommand)[0].args[0].input;
    expect(pw).toMatchObject({ Username: 'new-uuid', Permanent: true });
    expect(linkInput()?.DestinationUser?.ProviderAttributeValue).toBe('new-uuid');
    expect(linkInput()?.SourceUser?.ProviderName).toBe('SignInWithApple');
  });

  it('replaces an unconfirmed email sign-up instead of linking to it', async () => {
    cognito.on(ListUsersCommand).resolves({ Users: [{ Username: 'stale', UserStatus: 'UNCONFIRMED' }] });
    await handler(event());
    expect(cognito.commandCalls(AdminDeleteUserCommand)[0].args[0].input.Username).toBe('stale');
    expect(linkInput()?.DestinationUser?.ProviderAttributeValue).toBe('new-uuid');
  });

  it('finishes an email account left half-made by an earlier attempt', async () => {
    cognito.on(ListUsersCommand).resolves({ Users: [{ Username: 'half', UserStatus: 'FORCE_CHANGE_PASSWORD' }] });
    await handler(event());
    expect(cognito.commandCalls(AdminCreateUserCommand)).toHaveLength(0);
    expect(cognito.commandCalls(AdminSetUserPasswordCommand)[0].args[0].input.Username).toBe('half');
    expect(linkInput()?.DestinationUser?.ProviderAttributeValue).toBe('half');
  });

  it('does not link an email Google hasn’t verified', async () => {
    const out = await handler(event({ attrs: { email: 'a@b.co', email_verified: 'false' } }));
    expect(cognito.calls()).toHaveLength(0);
    expect(out.response.autoConfirmUser).toBe(true);
  });

  it('skips emails that could break the ListUsers filter', async () => {
    await handler(event({ attrs: { email: 'a"b@c.co', email_verified: 'true' } }));
    expect(cognito.calls()).toHaveLength(0);
  });

  it('leaves email-code sign-ups and its own AdminCreateUser alone', async () => {
    for (const triggerSource of ['PreSignUp_SignUp', 'PreSignUp_AdminCreateUser']) {
      const out = await handler(event({ triggerSource }));
      expect(out.response).toEqual({});
    }
    expect(cognito.calls()).toHaveLength(0);
  });

  it('fails the sign-in rather than silently making a second account', async () => {
    cognito.on(ListUsersCommand).rejects(new Error('throttled'));
    await expect(handler(event())).rejects.toThrow('throttled');
  });
});
