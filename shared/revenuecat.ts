// Pure mapping from RevenueCat webhook events to Plus subscription state per user.
// Docs: https://www.revenuecat.com/docs/integrations/webhooks/event-types-and-fields

import { PLUS_ENTITLEMENT } from './plan';

export interface RevenueCatEvent {
  type: string;
  id?: string;
  app_user_id?: string;
  original_app_user_id?: string;
  aliases?: string[];
  transferred_to?: string[];
  transferred_from?: string[];
  entitlement_ids?: string[] | null;
  product_id?: string;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number;
  environment?: string;
}

export interface PlusState {
  userId: string;
  productId: string | null;
  /** ISO time when access ends; null = never expires. A revoke sets this to the event time. */
  expiresAt: string | null;
  environment: string | null;
  /** RevenueCat event time, used to ignore events that arrive out of order. */
  eventMs: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Our RevenueCat app user IDs are Cognito `sub` UUIDs; anonymous RevenueCat IDs ($RCAnonymousID:...) are ignored. */
export function appUserId(e: RevenueCatEvent): string | null {
  const candidates = [e.app_user_id, e.original_app_user_id, ...(e.aliases ?? [])];
  return candidates.find((id): id is string => !!id && UUID.test(id)) ?? null;
}

const GRANTING = new Set([
  'INITIAL_PURCHASE',
  'RENEWAL',
  'PRODUCT_CHANGE',
  'UNCANCELLATION',
  'NON_RENEWING_PURCHASE',
  'SUBSCRIPTION_EXTENDED',
  'TEMPORARY_ENTITLEMENT_GRANT',
  // Cancelled or billing issue: access continues until expiration_at_ms.
  'CANCELLATION',
  'BILLING_ISSUE',
]);

/** Turn one webhook event into the Plus state to store for each affected user (often none). */
export function mapRevenueCatEvent(e: RevenueCatEvent, nowMs: number = Date.now()): PlusState[] {
  const eventMs = e.event_timestamp_ms ?? nowMs;
  const revoked = (userId: string): PlusState => ({
    userId,
    productId: e.product_id ?? null,
    expiresAt: new Date(eventMs).toISOString(),
    environment: e.environment ?? null,
    eventMs,
  });

  if (e.type === 'TRANSFER') {
    // The new owner's state arrives with its own events; only end access for the old owners.
    return (e.transferred_from ?? []).filter((id) => UUID.test(id)).map(revoked);
  }

  const entitles = (e.entitlement_ids ?? [PLUS_ENTITLEMENT]).includes(PLUS_ENTITLEMENT);
  const userId = appUserId(e);
  if (!userId || !entitles) return [];

  if (e.type === 'EXPIRATION') return [revoked(userId)];

  if (GRANTING.has(e.type)) {
    return [
      {
        userId,
        productId: e.product_id ?? null,
        expiresAt: e.expiration_at_ms ? new Date(e.expiration_at_ms).toISOString() : null,
        environment: e.environment ?? null,
        eventMs,
      },
    ];
  }
  return [];
}
