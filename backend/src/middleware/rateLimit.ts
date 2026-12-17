import type { NextFunction, Request, Response } from 'express';

/**
 * Small fixed-window limiter kept in memory. On Vercel each instance has its own counters, so this
 * only blunts bursts; swap in Upstash (as full-jeopardy does) if abuse shows up.
 */
export function rateLimit(opts: { limit: number; windowMs: number; key: (req: Request) => string }) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const k = opts.key(req);
    let b = buckets.get(k);
    if (!b || now >= b.resetAt) {
      b = { count: 0, resetAt: now + opts.windowMs };
      buckets.set(k, b);
      if (buckets.size > 10_000) {
        for (const [key, v] of buckets) if (now >= v.resetAt) buckets.delete(key);
      }
    }
    b.count++;
    if (b.count > opts.limit) {
      res.setHeader('Retry-After', Math.ceil((b.resetAt - now) / 1000));
      res.status(429).json({ error: 'rate_limited' });
      return;
    }
    next();
  };
}
