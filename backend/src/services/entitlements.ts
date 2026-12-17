import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { BatchWriteCommand, DeleteCommand, GetCommand, QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { isActive, monthKey, type TitleRef } from '../../../shared/plan';
import type { PlusState } from '../../../shared/revenuecat';
import { downloadsTable, dynamo, profilesTable } from '../lib/aws';

export interface StoredPlus {
  productId: string | null;
  expiresAt: string | null;
  environment: string | null;
  eventMs: number;
}

export interface Profile {
  userId: string;
  plus?: StoredPlus;
  createdAt?: string;
  updatedAt?: string;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const res = await dynamo.send(new GetCommand({ TableName: profilesTable(), Key: { userId } }));
  return (res.Item as Profile | undefined) ?? null;
}

export function profileIsPlus(p: Profile | null, now: Date): boolean {
  return !!p?.plus && isActive(p.plus.expiresAt, now);
}

/**
 * Store a user's Plus state. Ignores events older than the one already stored, because
 * RevenueCat webhooks can arrive out of order. Returns false when ignored.
 */
export async function applyPlusState(s: PlusState, now: Date = new Date()): Promise<boolean> {
  const plus: StoredPlus = {
    productId: s.productId,
    expiresAt: s.expiresAt,
    environment: s.environment,
    eventMs: s.eventMs,
  };
  try {
    await dynamo.send(
      new UpdateCommand({
        TableName: profilesTable(),
        Key: { userId: s.userId },
        UpdateExpression: 'SET plus = :plus, updatedAt = :now, createdAt = if_not_exists(createdAt, :now)',
        ConditionExpression: 'attribute_not_exists(plus) OR plus.eventMs <= :ms',
        ExpressionAttributeValues: { ':plus': plus, ':now': now.toISOString(), ':ms': s.eventMs },
      }),
    );
    return true;
  } catch (e) {
    if (
      e instanceof ConditionalCheckFailedException ||
      (e as { name?: string }).name === 'ConditionalCheckFailedException'
    ) {
      return false;
    }
    throw e;
  }
}

/** Title keys that count toward this month's free limit. */
export async function countedTitlesThisMonth(userId: string, now: Date): Promise<string[]> {
  const res = await dynamo.send(
    new QueryCommand({
      TableName: downloadsTable(),
      KeyConditionExpression: 'userId = :u AND begins_with(sk, :m)',
      FilterExpression: 'counted = :t',
      ExpressionAttributeValues: { ':u': userId, ':m': `${monthKey(now)}#`, ':t': true },
      ProjectionExpression: 'titleKey',
    }),
  );
  return (res.Items ?? []).map((i) => i.titleKey as string);
}

export interface DownloadRecord {
  userId: string;
  key: string;
  title: TitleRef;
  language: string;
  fileId: number;
  /** True when this download used a free title. Never flips back to false once set. */
  counted: boolean;
}

/** One item per user, month and title; repeat downloads bump a counter. Kept ~13 months (TTL). */
export async function recordDownload(r: DownloadRecord, now: Date): Promise<void> {
  const ttl = Math.floor(now.getTime() / 1000) + 400 * 24 * 3600;
  await dynamo.send(
    new UpdateCommand({
      TableName: downloadsTable(),
      Key: { userId: r.userId, sk: `${monthKey(now)}#${r.key}` },
      UpdateExpression:
        [
          'SET titleKey = :k, mediaType = :type, tmdbId = :tmdb, #lang = :lang, fileId = :file, lastAt = :now, #ttl = :ttl',
          'firstAt = if_not_exists(firstAt, :now)',
          r.counted ? 'counted = :true' : 'counted = if_not_exists(counted, :false)',
        ].join(', ') + ' ADD downloads :one',
      ExpressionAttributeNames: { '#lang': 'language', '#ttl': 'ttl' },
      ExpressionAttributeValues: {
        ':k': r.key,
        ':type': r.title.type,
        ':tmdb': r.title.tmdbId,
        ':lang': r.language,
        ':file': r.fileId,
        ':now': now.toISOString(),
        ':ttl': ttl,
        ':one': 1,
        ...(r.counted ? { ':true': true } : { ':false': false }),
      },
    }),
  );
}

/** Remove every stored record for a user (account deletion). */
export async function deleteUserData(userId: string): Promise<void> {
  let lastKey: Record<string, unknown> | undefined;
  do {
    const page = await dynamo.send(
      new QueryCommand({
        TableName: downloadsTable(),
        KeyConditionExpression: 'userId = :u',
        ExpressionAttributeValues: { ':u': userId },
        ProjectionExpression: 'userId, sk',
        ExclusiveStartKey: lastKey,
      }),
    );
    const items = page.Items ?? [];
    for (let i = 0; i < items.length; i += 25) {
      const chunk = items.slice(i, i + 25);
      await dynamo.send(
        new BatchWriteCommand({
          RequestItems: {
            [downloadsTable()]: chunk.map((it) => ({ DeleteRequest: { Key: { userId: it.userId, sk: it.sk } } })),
          },
        }),
      );
    }
    lastKey = page.LastEvaluatedKey;
  } while (lastKey);
  await dynamo.send(new DeleteCommand({ TableName: profilesTable(), Key: { userId } }));
}
