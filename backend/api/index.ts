import { app } from '../src/app';
import { validateEnv } from '../src/lib/env';

// Fail the deployment's first request loudly if a secret is missing.
validateEnv();

export default app;
