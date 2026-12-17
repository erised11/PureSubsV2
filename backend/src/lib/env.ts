import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(4100),
  AWS_REGION: z.string().default('us-east-1'),
  AWS_ACCESS_KEY_ID: z.string().min(1),
  AWS_SECRET_ACCESS_KEY: z.string().min(1),
  COGNITO_USER_POOL_ID: z.string().min(1),
  COGNITO_CLIENT_ID: z.string().min(1),
  PROFILES_TABLE: z.string().default('puresubs-profiles'),
  DOWNLOADS_TABLE: z.string().default('puresubs-downloads'),
  // Optional so accounts work before a key is available; subtitle routes answer 503 without it.
  OPENSUBTITLES_API_KEY: z.string().optional(),
  OPENSUBTITLES_USERNAME: z.string().optional(),
  OPENSUBTITLES_PASSWORD: z.string().optional(),
  REVENUECAT_WEBHOOK_AUTH: z.string().min(16),
  REVENUECAT_SECRET_KEY: z.string().optional(),
});

export type Env = z.infer<typeof schema>;

/** Validated once at startup in production so a missing secret fails loudly, not on the first request. */
export function validateEnv(): Env {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Missing or invalid environment variables:\n${lines}`);
  }
  return result.data;
}

/** Read a variable at call time (tests and local dev may set them after import). */
export function env(name: keyof Env): string | undefined {
  const v = process.env[name];
  return v === undefined || v === '' ? undefined : v;
}

export function requireEnv(name: keyof Env): string {
  const v = env(name);
  if (!v) throw new Error(`${name} is not set`);
  return v;
}
