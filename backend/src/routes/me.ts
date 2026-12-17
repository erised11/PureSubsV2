import { Router } from 'express';
import { FREE_TITLES_PER_MONTH, nextMonthStartUtc } from '../../../shared/plan';
import { deleteCognitoUser } from '../lib/cognito';
import { logger } from '../lib/logger';
import { requireAuth } from '../middleware/auth';
import { countedTitlesThisMonth, deleteUserData, getProfile, profileIsPlus } from '../services/entitlements';
import { deleteRevenueCatCustomer } from '../services/revenuecatApi';

export const meRouter = Router();

// GET /me -> plan and this month's free usage. freeTitlesLimit is null when free downloads are unlimited.
meRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const userId = req.user!.sub;
    const [profile, used] = await Promise.all([getProfile(userId), countedTitlesThisMonth(userId, now)]);
    res.json({
      userId,
      plus: profileIsPlus(profile, now),
      plusExpiresAt: profile?.plus?.expiresAt ?? null,
      freeTitlesLimit: FREE_TITLES_PER_MONTH,
      freeTitlesUsed: FREE_TITLES_PER_MONTH === null ? used.length : Math.min(used.length, FREE_TITLES_PER_MONTH),
      resetsAt: nextMonthStartUtc(now).toISOString(),
    });
  } catch (e) {
    next(e);
  }
});

// DELETE /me -> delete the account and its data (App Store guideline 5.1.1(v)).
// An active App Store subscription is not cancelled by this; the app tells the user to cancel it in Settings.
meRouter.delete('/me', requireAuth, async (req, res, next) => {
  try {
    const { sub, username } = req.user!;
    await deleteUserData(sub);
    await deleteRevenueCatCustomer(sub);
    await deleteCognitoUser(username);
    logger.info({ userId: sub }, 'account deleted');
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});
