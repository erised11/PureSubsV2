import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env'), quiet: true });

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { validateEnv } = require('./lib/env') as typeof import('./lib/env');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { app } = require('./app') as typeof import('./app');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { logger } = require('./lib/logger') as typeof import('./lib/logger');

const { PORT } = validateEnv();
// Bind on all interfaces so an iPhone on the same Wi-Fi can reach it.
app.listen(PORT, '0.0.0.0', () => logger.info(`PureSubs API on http://0.0.0.0:${PORT}`));
