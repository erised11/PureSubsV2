import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { logger } from './lib/logger';
import { meRouter } from './routes/me';
import { subtitlesRouter } from './routes/subtitles';
import { webhooksRouter } from './routes/webhooks';

export const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
// The iPhone app doesn't send an Origin; CORS only matters for browser tools.
app.use(cors({ origin: false }));
app.use(express.json({ limit: '200kb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});
app.use(subtitlesRouter);
app.use(meRouter);
app.use(webhooksRouter);

app.use((_req, res) => {
  res.status(404).json({ error: 'not_found' });
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  void _next;
  logger.error({ err }, 'unhandled error');
  res.status(500).json({ error: 'server_error' });
});
