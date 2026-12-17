import { mapRevenueCatEvent } from '../revenuecat';

const USER = '0f8fad5b-d9cb-469f-a165-70867728950e';
const OTHER = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

describe('mapRevenueCatEvent', () => {
  it('grants Plus on purchase until expiration', () => {
    const [s] = mapRevenueCatEvent({
      type: 'INITIAL_PURCHASE',
      app_user_id: USER,
      entitlement_ids: ['plus'],
      product_id: 'plus_monthly',
      expiration_at_ms: Date.UTC(2027, 0, 16),
      event_timestamp_ms: 1000,
      environment: 'PRODUCTION',
    });
    expect(s).toEqual({
      userId: USER,
      productId: 'plus_monthly',
      expiresAt: '2027-01-16T00:00:00.000Z',
      environment: 'PRODUCTION',
      eventMs: 1000,
    });
  });

  it('keeps access after cancellation until it expires', () => {
    const [s] = mapRevenueCatEvent({ type: 'CANCELLATION', app_user_id: USER, expiration_at_ms: Date.UTC(2027, 0, 1) });
    expect(s.expiresAt).toBe('2027-01-01T00:00:00.000Z');
  });

  it('ends access at the event time on expiration', () => {
    const [s] = mapRevenueCatEvent({ type: 'EXPIRATION', app_user_id: USER, event_timestamp_ms: Date.UTC(2027, 0, 2) });
    expect(s.expiresAt).toBe('2027-01-02T00:00:00.000Z');
  });

  it('finds the Cognito id among aliases and ignores anonymous ids', () => {
    expect(mapRevenueCatEvent({ type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc' })).toEqual([]);
    const [s] = mapRevenueCatEvent({ type: 'RENEWAL', app_user_id: '$RCAnonymousID:abc', aliases: [USER] });
    expect(s.userId).toBe(USER);
  });

  it('ignores other entitlements and informational events', () => {
    expect(mapRevenueCatEvent({ type: 'RENEWAL', app_user_id: USER, entitlement_ids: ['other'] })).toEqual([]);
    expect(mapRevenueCatEvent({ type: 'TEST', app_user_id: USER })).toEqual([]);
  });

  it('revokes the previous owners on transfer', () => {
    const out = mapRevenueCatEvent({
      type: 'TRANSFER',
      transferred_from: [OTHER, '$RCAnonymousID:x'],
      transferred_to: [USER],
    });
    expect(out.map((s) => s.userId)).toEqual([OTHER]);
  });
});
