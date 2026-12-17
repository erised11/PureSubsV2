import { PLUS_ENTITLEMENT } from '../../../shared/plan';
import type { PlusState } from '../../../shared/revenuecat';
import { env } from '../lib/env';
import { logger } from '../lib/logger';

const BASE = 'https://api.revenuecat.com/v1/subscribers';

/**
 * Ask RevenueCat directly whether a user has Plus. Used only when our table says no, to cover the
 * few seconds between a purchase and its webhook. Returns null when not configured or on error.
 */
export async function fetchPlusState(userId: string, now: Date = new Date()): Promise<PlusState | null> {
  const key = env('REVENUECAT_SECRET_KEY');
  if (!key) return null;
  try {
    const res = await fetch(`${BASE}/${encodeURIComponent(userId)}`, { headers: { Authorization: `Bearer ${key}` } });
    if (!res.ok) return null;
    const body = (await res.json()) as {
      subscriber?: { entitlements?: Record<string, { expires_date: string | null; product_identifier?: string }> };
    };
    const ent = body.subscriber?.entitlements?.[PLUS_ENTITLEMENT];
    if (!ent) return null;
    return {
      userId,
      productId: ent.product_identifier ?? null,
      expiresAt: ent.expires_date,
      environment: null,
      eventMs: now.getTime(),
    };
  } catch (e) {
    logger.warn({ err: e }, 'revenuecat lookup failed');
    return null;
  }
}

/** Delete the RevenueCat customer (account deletion). Best effort. */
export async function deleteRevenueCatCustomer(userId: string): Promise<void> {
  const key = env('REVENUECAT_SECRET_KEY');
  if (!key) return;
  const res = await fetch(`${BASE}/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${key}` },
  });
  if (!res.ok && res.status !== 404) logger.warn({ status: res.status }, 'revenuecat delete failed');
}
