import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import {
  BatchWriteCommand,
  DeleteCommand,
  GetCommand,
  QueryCommand,
  UpdateCommand,
  DynamoDBDocumentClient,
} from '@aws-sdk/lib-dynamodb';
import { mockClient } from 'aws-sdk-client-mock';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/cognito', () => ({
  verifyAccessToken: vi.fn(async (token: string) => {
    if (token !== 'good') throw new Error('bad token');
    return { sub: USER, username: 'Google_123' };
  }),
  deleteCognitoUser: vi.fn(async () => {}),
}));
vi.mock('../services/subtitles', () => ({
  search: vi.fn(async () => [{ fileId: 1, release: 'R' }]),
  download: vi.fn(async () => ({ content: 'SRT', fileName: 'a.srt' })),
}));

const USER = '0f8fad5b-d9cb-469f-a165-70867728950e';

import { app } from '../app';
import { deleteCognitoUser } from '../lib/cognito';
import { download, search } from '../services/subtitles';

const ddb = mockClient(DynamoDBDocumentClient);
const auth = { Authorization: 'Bearer good' };
const body = { fileId: 9, type: 'movie', tmdbId: 438631, language: 'en' };

function givenUsage(titles: string[], plusUntil?: string | null) {
  ddb.on(GetCommand).resolves({
    Item: plusUntil === undefined ? { userId: USER } : { userId: USER, plus: { expiresAt: plusUntil, eventMs: 1 } },
  });
  ddb.on(QueryCommand).resolves({ Items: titles.map((titleKey) => ({ titleKey })) });
  ddb.on(UpdateCommand).resolves({});
}

beforeEach(() => {
  ddb.reset();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('without an OpenSubtitles key', () => {
  it('answers 503 not_configured for search and download', async () => {
    const saved = process.env.OPENSUBTITLES_API_KEY;
    delete process.env.OPENSUBTITLES_API_KEY;
    try {
      const search = await request(app).get('/subtitles?type=movie&tmdbId=1&languages=en');
      const dl = await request(app).post('/subtitles/download').set(auth).send(body);
      expect([search.status, search.body.error, dl.status]).toEqual([503, 'not_configured', 503]);
    } finally {
      process.env.OPENSUBTITLES_API_KEY = saved;
    }
  });
});

describe('GET /subtitles', () => {
  it('is public, validated and cacheable', async () => {
    const res = await request(app).get('/subtitles?type=movie&tmdbId=438631&languages=en,es');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.headers['cache-control']).toMatch(/s-maxage/);
    expect(search).toHaveBeenCalledWith({ type: 'movie', tmdbId: 438631, languages: ['en', 'es'] });
  });

  it('rejects bad input', async () => {
    expect((await request(app).get('/subtitles?type=show&tmdbId=1&languages=en')).status).toBe(400);
    expect((await request(app).get('/subtitles?type=movie&tmdbId=1&languages=en;drop')).status).toBe(400);
  });
});

describe('POST /subtitles/download', () => {
  it('needs a valid token', async () => {
    expect((await request(app).post('/subtitles/download').send(body)).status).toBe(401);
    const res = await request(app).post('/subtitles/download').set({ Authorization: 'Bearer nope' }).send(body);
    expect(res.body).toEqual({ error: 'sign_in_required' });
  });

  it('uses a free title and records it as counted', async () => {
    givenUsage([]);
    const res = await request(app).post('/subtitles/download').set(auth).send(body);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ content: 'SRT', fileName: 'a.srt', plus: false, remaining: 1 });
    const update = ddb.commandCalls(UpdateCommand)[0].args[0].input;
    expect(update.Key!.sk).toMatch(/^\d{4}-\d{2}#movie:438631$/);
    expect(update.UpdateExpression).toContain('counted = :true');
    // Only counted downloads this month are read back for the quota.
    const q = ddb.commandCalls(QueryCommand)[0].args[0].input;
    expect(q.FilterExpression).toBe('counted = :t');
  });

  it('allows re-downloading a used title without counting again', async () => {
    givenUsage(['movie:1', 'movie:438631']);
    const res = await request(app).post('/subtitles/download').set(auth).send(body);
    expect(res.status).toBe(200);
    expect(res.body.remaining).toBe(0);
    expect(ddb.commandCalls(UpdateCommand)[0].args[0].input.UpdateExpression).toContain('if_not_exists(counted');
  });

  it('lets a translation in another language of an already-counted title through at the limit', async () => {
    // Both free titles are used, one of them this film; its Spanish translation must still download.
    givenUsage(['movie:1', 'movie:438631']);
    const res = await request(app)
      .post('/subtitles/download')
      .set(auth)
      .send({ ...body, fileId: 777, language: 'es' });
    expect(res.status).toBe(200);
    // The usage row is per title, not per language, so the same row is touched again.
    const update = ddb.commandCalls(UpdateCommand)[0].args[0].input;
    expect(update.Key!.sk).toMatch(/^\d{4}-\d{2}#movie:438631$/);
    expect(update.UpdateExpression).toContain('if_not_exists(counted');
  });

  it('returns 402 when the free titles are used up', async () => {
    givenUsage(['movie:1', 'movie:2']);
    const res = await request(app).post('/subtitles/download').set(auth).send(body);
    expect(res.status).toBe(402);
    expect(res.body).toMatchObject({ error: 'quota_exceeded', limit: 2 });
    expect(download).not.toHaveBeenCalled();
  });

  it('never limits Plus', async () => {
    givenUsage(['movie:1', 'movie:2'], '2999-01-01T00:00:00.000Z');
    const res = await request(app).post('/subtitles/download').set(auth).send(body);
    expect(res.body).toMatchObject({ plus: true, remaining: null });
  });

  it('treats an expired Plus as free', async () => {
    givenUsage(['movie:1', 'movie:2'], '2000-01-01T00:00:00.000Z');
    expect((await request(app).post('/subtitles/download').set(auth).send(body)).status).toBe(402);
  });

  it('checks RevenueCat before refusing, for purchases the webhook has not delivered yet', async () => {
    process.env.REVENUECAT_SECRET_KEY = 'sk_test';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ subscriber: { entitlements: { plus: { expires_date: '2999-01-01T00:00:00Z' } } } }),
      })),
    );
    givenUsage(['movie:1', 'movie:2']);
    const res = await request(app).post('/subtitles/download').set(auth).send(body);
    delete process.env.REVENUECAT_SECRET_KEY;
    expect(res.status).toBe(200);
    expect(res.body.plus).toBe(true);
    // Stored the Plus state it found.
    expect(
      ddb.commandCalls(UpdateCommand).some((c) => c.args[0].input.Key!.userId === USER && !c.args[0].input.Key!.sk),
    ).toBe(true);
  });

  it('validates the body', async () => {
    const res = await request(app)
      .post('/subtitles/download')
      .set(auth)
      .send({ ...body, fileId: 'x' });
    expect(res.status).toBe(400);
  });
});

describe('GET /me', () => {
  it('reports plan and usage', async () => {
    givenUsage(['movie:1']);
    const res = await request(app).get('/me').set(auth);
    expect(res.body).toMatchObject({ userId: USER, plus: false, freeTitlesLimit: 2, freeTitlesUsed: 1 });
  });
});

describe('DELETE /me', () => {
  it('deletes data, then the Cognito user', async () => {
    ddb.on(QueryCommand).resolves({ Items: [{ userId: USER, sk: '2026-12#movie:1' }] });
    ddb.on(BatchWriteCommand).resolves({});
    ddb.on(DeleteCommand).resolves({});
    const res = await request(app).delete('/me').set(auth);
    expect(res.status).toBe(204);
    expect(ddb.commandCalls(BatchWriteCommand)).toHaveLength(1);
    expect(ddb.commandCalls(DeleteCommand)[0].args[0].input.Key).toEqual({ userId: USER });
    expect(deleteCognitoUser).toHaveBeenCalledWith('Google_123');
  });
});

describe('POST /webhooks/revenuecat', () => {
  const event = { type: 'INITIAL_PURCHASE', app_user_id: USER, expiration_at_ms: 4102444800000, event_timestamp_ms: 5 };

  it('rejects a wrong secret', async () => {
    const res = await request(app).post('/webhooks/revenuecat').set({ Authorization: 'Bearer wrong' }).send({ event });
    expect(res.status).toBe(401);
  });

  it('stores Plus with an out-of-order guard', async () => {
    ddb.on(UpdateCommand).resolves({});
    const res = await request(app)
      .post('/webhooks/revenuecat')
      .set({ Authorization: 'Bearer hook-secret' })
      .send({ api_version: '1.0', event });
    expect(res.status).toBe(200);
    const input = ddb.commandCalls(UpdateCommand)[0].args[0].input;
    expect(input.ConditionExpression).toContain('plus.eventMs <= :ms');
    expect(input.ExpressionAttributeValues![':plus']).toMatchObject({
      expiresAt: '2100-01-01T00:00:00.000Z',
      eventMs: 5,
    });
  });

  it('acknowledges stale events without failing', async () => {
    ddb.on(UpdateCommand).rejects(new ConditionalCheckFailedException({ message: 'stale', $metadata: {} }));
    const res = await request(app)
      .post('/webhooks/revenuecat')
      .set({ Authorization: 'Bearer hook-secret' })
      .send({ event });
    expect(res.status).toBe(200);
  });
});
