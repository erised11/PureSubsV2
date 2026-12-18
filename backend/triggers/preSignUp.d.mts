export interface PreSignUpEvent {
  triggerSource: string;
  userPoolId: string;
  userName: string;
  request: { userAttributes: Record<string, string> };
  response: { autoConfirmUser?: boolean; autoVerifyEmail?: boolean; autoVerifyPhone?: boolean };
}

export function providerFromUserName(userName: string): { providerName: string; providerUserId: string };

export function handler(event: PreSignUpEvent): Promise<PreSignUpEvent>;
