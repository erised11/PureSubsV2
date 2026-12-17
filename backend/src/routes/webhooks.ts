import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { mapRevenueCatEvent, type RevenueCatEvent } from '../../../shared/revenuecat';
import { requireEnv } from '../lib/env';
import { logger } from '../lib/logger';
import { applyPlusState } from '../services/entitlements';

export const webhooksRouter = Router();

function sameSecret(given: string | undefined, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// POST /webhooks/revenuecat. RevenueCat sends the configured Authorization header value verbatim.
webhooksRouter.post('/webhooks/revenuecat', async (req, res, next) => {
  if (!sameSecret(req.headers.authorization, requireEnv('REVENUECAT_WEBHOOK_AUTH'))) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const event = req.body?.event as RevenueCatEvent | undefined;
  if (!event?.type) {
    res.status(400).json({ error: 'bad_request' });
    return;
  }
  try {
    const states = mapRevenueCatEvent(event);
    for (const s of states) {
      const applied = await applyPlusState(s);
      logger.info({ type: event.type, userId: s.userId, applied }, 'revenuecat event');
    }
    res.json({ ok: true });
  } catch (e) {
    // Non-2xx makes RevenueCat retry later.
    next(e);
  }
});
