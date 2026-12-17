import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, type TokenUser } from '../lib/cognito';

declare module 'express-serve-static-core' {
  interface Request {
    user?: TokenUser;
  }
}

/** Requires a valid Cognito access token. 401 { error: 'sign_in_required' } otherwise. */
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      req.user = await verifyAccessToken(header.slice(7));
      next();
      return;
    } catch {
      // fall through
    }
  }
  res.status(401).json({ error: 'sign_in_required' });
}
