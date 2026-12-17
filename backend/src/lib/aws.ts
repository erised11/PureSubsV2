import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const region = process.env.AWS_REGION ?? 'us-east-1';
// The SDK reads AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY from the environment itself.

export const dynamo = DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
  marshallOptions: { removeUndefinedValues: true },
});

export const cognito = new CognitoIdentityProviderClient({ region });

export const profilesTable = () => process.env.PROFILES_TABLE ?? 'puresubs-profiles';
export const downloadsTable = () => process.env.DOWNLOADS_TABLE ?? 'puresubs-downloads';
