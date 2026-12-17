import { Router } from 'express';
import { z } from 'zod';
import { OpenSubtitlesError } from '../../../shared/opensubtitles';
import { decideDownload, FREE_TITLES_PER_MONTH, nextMonthStartUtc, titleKey } from '../../../shared/plan';
import { env } from '../lib/env';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { rateLimit } from '../middleware/rateLimit';
import {
  applyPlusState,
  countedTitlesThisMonth,
  getProfile,
  profileIsPlus,
  recordDownload,
} from '../services/entitlements';
import { fetchPlusState } from '../services/revenuecatApi';
import { download, search } from '../services/subtitles';
import { isActive } from '../../../shared/plan';

export const subtitlesRouter = Router();

// Until an OpenSubtitles API key is configured, say so instead of failing with a 500.
subtitlesRouter.use('/subtitles', (_req, res, next) => {
  if (env('OPENSUBTITLES_API_KEY')) {
    next();
    return;
  }
  res.status(503).json({ error: 'not_configured' });
});

const int = z.coerce.number().int().nonnegative();

const searchQuery = z.object({
  type: z.enum(['movie', 'tv']),
  tmdbId: int.positive(),
  languages: z
    .string()
    .regex(/^[a-z]{2,3}(-[a-z]{2})?(,[a-z]{2,3}(-[a-z]{2})?)*$/i)
    .transform((s) => s.split(',')),
  season: int.optional(),
  episode: int.optional(),
});

// GET /subtitles?type=movie&tmdbId=438631&languages=en
// Public: browsing the list costs nothing. Cached at the edge for a few hours.
subtitlesRouter.get(
  '/subtitles',
  rateLimit({ limit: 60, windowMs: 60_000, key: (req) => `s:${req.ip}` }),
  async (req, res, next) => {
    const q = searchQuery.safeParse(req.query);
    if (!q.success) {
      res.status(400).json({ error: 'bad_request' });
      return;
    }
    try {
      const data = await search(q.data);
      res.setHeader('Cache-Control', 'public, max-age=600, s-maxage=21600');
      res.json({ data });
    } catch (e) {
      next(e);
    }
  },
);

const downloadBody = z.object({
  fileId: z.number().int().positive(),
  type: z.enum(['movie', 'tv']),
  tmdbId: z.number().int().positive(),
  season: z.number().int().nonnegative().nullish(),
  episode: z.number().int().nonnegative().nullish(),
  language: z.string().min(2).max(8),
});

// POST /subtitles/download
//   200 { content, fileName, plus, remaining }
//   401 { error: 'sign_in_required' }
//   402 { error: 'quota_exceeded', limit, resetsAt }
subtitlesRouter.post(
  '/subtitles/download',
  requireAuth,
  rateLimit({ limit: 20, windowMs: 60_000, key: (req) => `d:${req.user!.sub}` }),
  async (req, res, next) => {
    const parsed = downloadBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'bad_request' });
      return;
    }
    const body = parsed.data;
    const userId = req.user!.sub;
    const now = new Date();
    const key = titleKey(body);

    try {
      const [profile, used] = await Promise.all([getProfile(userId), countedTitlesThisMonth(userId, now)]);
      let plus = profileIsPlus(profile, now);
      let decision = decideDownload(plus, used, key);

      // Only reachable while shared/plan.ts sets a free limit (there is none right now).
      if (!decision.allowed) {
        // Maybe they just bought Plus and the webhook hasn't landed yet.
        const live = await fetchPlusState(userId, now);
        if (live && isActive(live.expiresAt, now)) {
          await applyPlusState(live, now);
          plus = true;
          decision = decideDownload(true, used, key);
        }
      }
      if (!decision.allowed) {
        res.status(402).json({
          error: 'quota_exceeded',
          limit: FREE_TITLES_PER_MONTH,
          resetsAt: nextMonthStartUtc(now).toISOString(),
        });
        return;
      }

      let file;
      try {
        file = await download(body.fileId);
      } catch (e) {
        if (e instanceof OpenSubtitlesError) {
          logger.error({ status: e.status, fileId: body.fileId }, 'opensubtitles download failed');
          // 406 = our OpenSubtitles account hit its daily limit.
          res.status(e.status === 406 ? 503 : 502).json({ error: e.status === 406 ? 'busy' : 'download_failed' });
          return;
        }
        throw e;
      }

      await recordDownload(
        {
          userId,
          key,
          title: body,
          language: body.language,
          fileId: body.fileId,
          // Only a free user's first download of a title counts toward the free limit.
          counted: decision.consumesFreeTitle,
        },
        now,
      );

      res.json({
        content: file.content,
        fileName: file.fileName,
        plus,
        // null = no limit applies (Plus, or no free limit at the moment).
        remaining: Number.isFinite(decision.remaining) ? decision.remaining : null,
      });
    } catch (e) {
      next(e);
    }
  },
);
