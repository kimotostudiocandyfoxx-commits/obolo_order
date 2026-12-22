import { z } from 'zod';
import { MoneyEnv } from './money/env';

/**
 * Environment (zod, same style as apps/api/src/config.ts). CORE_ENV says which world this process is:
 *  - 'test' = the core-test environment (test data, test money, dev auth allowed when switched on)
 *  - 'real' = the real environment (no test rows, no dev auth, no seed)
 * Nothing here ever defaults to 'real': a missing CORE_ENV is an error, so a test process cannot be mistaken for a real one.
 */
const boolFlag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
const Env = z.object({
  ...MoneyEnv.shape, // mana, making cost, storage fee (M2)
  CORE_ENV: z.enum(['test', 'real']),
  /** only honoured when CORE_ENV=test; `on` lets a request name a user with the x-dev-user header (tests and local lab only) */
  CORE_DEV_AUTH: z.enum(['on', 'off']).default('off'),
  PORT: z.coerce.number().int().min(0).max(65535).default(8080),
  HOST: z.string().default('0.0.0.0'),
  DATABASE_URL: z.string().min(1),
  /** the old API (apps/api): the token bridge asks it who the bearer token belongs to (GET /me). Read-only use. */
  OLD_API_URL: z.string().url().optional(),
  OLD_API_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(3000),
  /** how long a verified token is trusted without asking the old API again (CORE-DESIGN §0.4: 60 s) */
  AUTH_CACHE_SECONDS: z.coerce.number().int().min(0).max(300).default(60),
  /** public base of the media bucket: url = base + storage_key (R2 public base; empty = keys are returned as relative paths) */
  MEDIA_PUBLIC_BASE: z.string().default(''),
  /** extra browser origins allowed to call the core (comma list; exact origins or https://*.example.com); the built-in list is in cors.ts */
  CORS_ORIGINS: z.string().default(''),
  /** a request slower than this (ms) is logged at warn with `slow: true` (the slow-request alert reads it) */
  SLOW_REQUEST_MS: z.coerce.number().int().min(50).max(60_000).default(1500),
  /**
   * Profile flags, all OFF by default and strings so a typo is an error. PROFILE_WRITE_ENABLED lets PUT /v1/me/profile write.
   * FACE_PHOTO_ENABLED and LEGAL_GATE_L1_L12_PASSED (the lawyer list L1-L12, SIGN-OFF.md) must BOTH be true before any face feature
   * (avatar kind 'face', the photo route) can work; the owner flips the legal one only after the review.
   */
  PROFILE_WRITE_ENABLED: boolFlag,
  FACE_PHOTO_ENABLED: boolFlag,
  LEGAL_GATE_L1_L12_PASSED: boolFlag,
  GIT_SHA: z.string().default('dev'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});
export type CoreConfig = z.infer<typeof Env> & { devAuth: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): CoreConfig {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    // never print values (they may hold secrets): names and problems only
    throw new Error(`Bad core configuration: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  }
  const c = parsed.data;
  if (c.CORE_DEV_AUTH === 'on' && c.CORE_ENV !== 'test') throw new Error('CORE_DEV_AUTH=on is only allowed when CORE_ENV=test');
  if (c.CORE_ENV === 'real' && !c.OLD_API_URL) throw new Error('OLD_API_URL is required when CORE_ENV=real');
  return { ...c, devAuth: c.CORE_ENV === 'test' && c.CORE_DEV_AUTH === 'on' };
}
