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
  /** connections one instance may hold. A small shared Cloud SQL instance allows only a few dozen in total (all services together): keep instances x this small */
  DB_POOL_MAX: z.coerce.number().int().min(1).max(20).default(10),
  /** the old API (apps/api): the token bridge asks it who the bearer token belongs to (GET /me). Read-only use. */
  OLD_API_URL: z.string().url().optional(),
  OLD_API_TIMEOUT_MS: z.coerce.number().int().min(100).max(30_000).default(3000),
  /** how long a verified token is trusted without asking the old API again (CORE-DESIGN §0.4: 60 s) */
  AUTH_CACHE_SECONDS: z.coerce.number().int().min(0).max(300).default(60),
  /** public base of the media bucket: url = base + storage_key (R2 public base; empty = keys are returned as relative paths) */
  MEDIA_PUBLIC_BASE: z.string().default(''),
  /**
   * The core's OWN media bucket on Cloudflare R2 (S3 API). All four R2_* must be set together (a partial set is an error); none = no storage
   * (uploads and generated figures answer 503 / fail). The two keys are secrets: only on the deployed service (Secret Manager), never in a file.
   * R2_ENDPOINT overrides https://<account>.r2.cloudflarestorage.com (tests, a local S3). Public reads go through MEDIA_PUBLIC_BASE (required with R2).
   */
  R2_ACCOUNT_ID: z.string().min(1).optional(),
  R2_BUCKET: z.string().min(3).optional(),
  R2_ACCESS_KEY_ID: z.string().min(1).optional(),
  R2_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  R2_ENDPOINT: z.string().url().optional(),
  /** how many reverse proxies stand in front of the core: Cloud Run = 1 (then req.ip is the real client address, which the per-address login limit needs); 0 = none */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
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
  /** Stage 3A, both OFF by default (the routes answer FEATURE_DISABLED): COLLECT_CORE_ENABLED = Bluena collect + folders (/v1/me/bluena, /v1/me/collects, /v1/me/collect-folders); PLACE_CORE_ENABLED = placed items (/v1/me/placements) */
  /**
   * Saturn (the voice planet, Phase 1 = My Saturn) is CLOSED by default: while off, voice works, the Saturn plaza and the orb feed answer PLANET_NOT_OPEN (404).
   * Opening it is a per-planet decision (like Jupiter / Mercury); no age tiers exist (deferred until the app is complete).
   */
  SATURN_ENABLED: boolFlag,
  COLLECT_CORE_ENABLED: boolFlag,
  PLACE_CORE_ENABLED: boolFlag,
  FACE_PHOTO_ENABLED: boolFlag,
  LEGAL_GATE_L1_L12_PASSED: boolFlag,
  /**
   * Face figure generation (stage 2B), OFF by default. The photo route works only with FACE_PHOTO_ENABLED AND LEGAL_GATE_L1_L12_PASSED AND
   * FACE_FIGURE_ENABLED. FIGURE_GENERATOR: 'fake' (tests / dev:local, test environment only) or 'runware' (needs RUNWARE_API_KEY, which is
   * a secret: set it only on the deployed service, never in a file). FIGURE_TOTAL_CAP_YEN stops all generation once the figure jobs have
   * cost that much in total (0 = never allowed); FIGURE_DAILY_LIMIT is per member over a rolling 24 hours.
   */
  FACE_FIGURE_ENABLED: boolFlag,
  FIGURE_GENERATOR: z.enum(['fake', 'runware']).default('fake'),
  RUNWARE_API_KEY: z.string().min(8).optional(),
  FIGURE_ROBE_REF_PATH: z.string().optional(),
  FIGURE_DAILY_LIMIT: z.coerce.number().int().min(1).max(20).default(3),
  FIGURE_TOTAL_CAP_YEN: z.coerce.number().min(0).max(1_000_000).default(0),
  FIGURE_USER_CAP_YEN: z.coerce.number().min(1).max(100).default(12),
  /**
   * ROBE REPAINT (stage 3B round 4): after the member confirms colour + style the image model repaints the finished figure's robe once (about 3.5 yen) and only the robe is
   * composited over the original figure. OFF by default; needs the figure flags too (same kill switch). Per member: at most ROBE_REPAINT_MAX_PER_FIGURE variants per figure and
   * ROBE_REPAINT_USER_CAP_YEN in total; ROBE_REPAINT_TOTAL_CAP_YEN stops all repaints (0 = never allowed).
   */
  ROBE_REPAINT_ENABLED: boolFlag,
  ROBE_REPAINT_MAX_PER_FIGURE: z.coerce.number().int().min(1).max(16).default(3),
  ROBE_REPAINT_USER_CAP_YEN: z.coerce.number().min(1).max(100).default(12),
  ROBE_REPAINT_TOTAL_CAP_YEN: z.coerce.number().min(0).max(1_000_000).default(0),
  FIGURE_MAX_PHOTO_BYTES: z.coerce.number().int().min(10_000).max(12_000_000).default(6_000_000),
  FIGURE_TIMEOUT_SECONDS: z.coerce.number().int().min(10).max(900).default(180),
  FIGURE_FAKE_DELAY_MS: z.coerce.number().int().min(0).max(120_000).default(0),
  FIGURE_FAKE_FAIL: boolFlag,
  /**
   * The member's own 3D head (stage 3B), made in the background from the FINISHED figure (never the photo). OFF by default; it also needs the three
   * face flags above (a closed figure gate closes this too: the FIGURE flags are its kill switch). HEAD3D_GENERATOR: 'fake' (test environment only) or
   * 'runware' (the same RUNWARE_API_KEY, R2 storage and the derive libraries). HEAD3D_TOTAL_CAP_YEN stops all head jobs once they have cost that much
   * (0 = never allowed); HEAD3D_DAILY_LIMIT is per member over a rolling 24 hours; HEAD3D_USER_CAP_YEN is the most one member's job may spend.
   */
  HEAD3D_ENABLED: boolFlag,
  /** stage 3B round 4: find the baked sunglasses in each new head and send their place with the fit, so the plaza draws a clean round pair over them (off by default) */
  HEAD3D_CLEAN_GLASSES: boolFlag,
  HEAD3D_GENERATOR: z.enum(['fake', 'runware']).default('fake'),
  HEAD3D_DAILY_LIMIT: z.coerce.number().int().min(1).max(20).default(3),
  HEAD3D_TOTAL_CAP_YEN: z.coerce.number().min(0).max(1_000_000).default(0),
  /** the most ONE member's avatar may cost in total (figure + 3D head + robe repaint, failures and re-rolls included), in yen: the avatar's maximum charge is this x 1.08 (about 80 mana). Both jobs check it. */
  AVATAR_USER_CAP_YEN: z.coerce.number().min(10).max(1000).default(74),
  HEAD3D_USER_CAP_YEN: z.coerce.number().min(1).max(300).default(120),
  HEAD3D_TIMEOUT_SECONDS: z.coerce.number().int().min(30).max(1800).default(420),
  HEAD3D_MAX_CONCURRENT: z.coerce.number().int().min(1).max(20).default(2),
  HEAD3D_FAKE_DELAY_MS: z.coerce.number().int().min(0).max(120_000).default(0),
  HEAD3D_FAKE_FAIL: boolFlag,
  /**
   * Core-native login (e-mail one-time code), OFF by default. With it on, AUTH_PEPPER (>= 32 characters, a secret) is required.
   * AUTH_SIGNUP_ENABLED: may a new address create an account? (off = only existing accounts can log in; unknown addresses get the same
   * answer and no mail). MAIL_REAL_ENABLED: send through the real mail provider (needs MAIL_API_KEY and MAIL_FROM); off = the console
   * sender, which prints the code and is allowed only with CORE_ENV=test.
   */
  AUTH_NATIVE_ENABLED: boolFlag,
  AUTH_SIGNUP_ENABLED: boolFlag,
  MAIL_REAL_ENABLED: boolFlag,
  AUTH_PEPPER: z.string().min(32).optional(),
  MAIL_API_KEY: z.string().min(1).optional(),
  MAIL_FROM: z.string().min(3).optional(),
  AUTH_CODE_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(600),
  AUTH_RESEND_SECONDS: z.coerce.number().int().min(10).max(600).default(60),
  AUTH_MAX_CODES_PER_HOUR: z.coerce.number().int().min(1).max(30).default(5),
  AUTH_MAX_IP_CODES_PER_HOUR: z.coerce.number().int().min(1).max(500).default(20),
  AUTH_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
  AUTH_SESSION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  /**
   * Invite LINKS (https://<INVITE_LINK_BASE>/join/<code>). INVITE_LINK_BASE: the web address the owner pastes into LINE (the admin API and the mint CLI print ready links with it).
   * INVITE_LINK_DAYS: how long a link works when nobody passes --days (single use, expires). INVITE_PREVIEW_PER_MINUTE: how often ONE client may look a link up (the preview never uses it up).
   * INVITE_MEMBER_ENABLED: members may make a link themselves (POST /v1/me/invites); OFF by default (6A: a member-issued invite is meant to be paid for by a gem, which is not on sale yet).
   * While on, a member's links are PLAIN (no mana) and capped: INVITE_MEMBER_MAX in total, one open at a time.
   */
  INVITE_LINK_BASE: z.string().url().default('https://www.obolo.life'),
  INVITE_LINK_DAYS: z.coerce.number().int().min(1).max(365).default(14),
  INVITE_PREVIEW_PER_MINUTE: z.coerce.number().int().min(1).max(600).default(20),
  /** 3D-failure telemetry (POST /v1/telemetry/gl, one log line each, no database): per client address and for the whole service, per minute */
  GL_TELEMETRY_PER_MINUTE: z.coerce.number().int().min(1).max(600).default(20),
  GL_TELEMETRY_GLOBAL_PER_MINUTE: z.coerce.number().int().min(1).max(100000).default(1200),
  INVITE_MEMBER_ENABLED: boolFlag,
  INVITE_MEMBER_MAX: z.coerce.number().int().min(1).max(50).default(3),
  /**
   * Admin API (stage 5C, /v1/admin/*). A long random secret (>= 32 characters) from Secret Manager (obolo-core-admin-token); when it is absent
   * the admin routes do not exist (404). It is the ONLY credential of the admin surface: keep it off every device but a password manager.
   */
  ADMIN_TOKEN: z.string().min(32).max(200).optional(),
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
  if (c.CORE_ENV === 'real' && !c.OLD_API_URL && !c.AUTH_NATIVE_ENABLED) throw new Error('OLD_API_URL is required when CORE_ENV=real (or switch AUTH_NATIVE_ENABLED on)');
  if (c.FACE_FIGURE_ENABLED && c.FIGURE_GENERATOR === 'fake' && c.CORE_ENV !== 'test') throw new Error('FIGURE_GENERATOR=fake is only allowed when CORE_ENV=test');
  if (c.FACE_FIGURE_ENABLED && c.FIGURE_GENERATOR === 'runware' && (!c.RUNWARE_API_KEY || !c.FIGURE_ROBE_REF_PATH)) throw new Error('RUNWARE_API_KEY and FIGURE_ROBE_REF_PATH are required when FIGURE_GENERATOR=runware');
  if (c.HEAD3D_ENABLED && c.HEAD3D_GENERATOR === 'fake' && c.CORE_ENV !== 'test') throw new Error('HEAD3D_GENERATOR=fake is only allowed when CORE_ENV=test');
  if (c.HEAD3D_ENABLED && c.HEAD3D_GENERATOR === 'runware' && !c.RUNWARE_API_KEY) throw new Error('RUNWARE_API_KEY is required when HEAD3D_GENERATOR=runware');
  if (c.AVATAR_FIGURE_MAX_MANA >= c.AVATAR_MAX_MANA) throw new Error('AVATAR_FIGURE_MAX_MANA must be below AVATAR_MAX_MANA (the 3D head gets the rest)');
  if (c.AVATAR_BILLING_ENABLED && c.AVATAR_MAX_MANA > c.INVITE_GIFT_MANA) throw new Error('AVATAR_MAX_MANA must not exceed INVITE_GIFT_MANA: a new member must always be able to afford the avatar');
  if (c.PAY_ENABLED && c.PAY_PROVIDER === 'komoju' && (!c.KOMOJU_SECRET_KEY || !c.KOMOJU_WEBHOOK_SECRET)) throw new Error('KOMOJU_SECRET_KEY and KOMOJU_WEBHOOK_SECRET are required when PAY_ENABLED=true');
  if (c.PAY_ENABLED && c.PAY_PROVIDER === 'fake' && c.CORE_ENV !== 'test') throw new Error('PAY_PROVIDER=fake is only allowed when CORE_ENV=test');
  if (c.PAY_ENABLED && !c.AUTH_PEPPER) throw new Error('AUTH_PEPPER is required when PAY_ENABLED=true (gem invite codes are derived from it)');
  if (c.AUTH_NATIVE_ENABLED && !c.AUTH_PEPPER) throw new Error('AUTH_PEPPER (at least 32 characters) is required when AUTH_NATIVE_ENABLED=true');
  if (c.MAIL_REAL_ENABLED && (!c.MAIL_API_KEY || !c.MAIL_FROM)) throw new Error('MAIL_API_KEY and MAIL_FROM are required when MAIL_REAL_ENABLED=true');
  if (c.AUTH_NATIVE_ENABLED && c.CORE_ENV === 'real' && !c.MAIL_REAL_ENABLED) throw new Error('The real environment cannot use the console mail sender: set MAIL_REAL_ENABLED=true');
  const r2 = [c.R2_ACCOUNT_ID, c.R2_BUCKET, c.R2_ACCESS_KEY_ID, c.R2_SECRET_ACCESS_KEY].filter(Boolean).length;
  if (r2 !== 0 && r2 !== 4) throw new Error('R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY must all be set, or none');
  if (r2 === 4 && !c.MEDIA_PUBLIC_BASE) throw new Error('MEDIA_PUBLIC_BASE (the bucket\'s public address) is required when R2 is configured');
  if (c.HEAD3D_ENABLED && c.HEAD3D_GENERATOR === 'runware' && r2 !== 4) throw new Error('HEAD3D_GENERATOR=runware needs the R2_* storage settings (head files are stored there)');
  if (c.FACE_FIGURE_ENABLED && c.FIGURE_GENERATOR === 'runware' && r2 !== 4) throw new Error('FIGURE_GENERATOR=runware needs the R2_* storage settings (generated figures are stored there)');
  if (c.CORE_ENV === 'real') {
    if (c.FIGURE_FAKE_FAIL || c.FIGURE_FAKE_DELAY_MS > 0) throw new Error('The fake-figure switches are only allowed when CORE_ENV=test');
    if (c.HEAD3D_FAKE_FAIL || c.HEAD3D_FAKE_DELAY_MS > 0) throw new Error('The fake-head switches are only allowed when CORE_ENV=test');
  }
  return { ...c, devAuth: c.CORE_ENV === 'test' && c.CORE_DEV_AUTH === 'on' };
}

/**
 * The small configuration of the admin jobs (migrate, mint invites): only the environment name, the database and (to mint) the pepper.
 * They must not need the service's mail / storage / login settings, and must never run with a half-valid service configuration.
 */
const AdminEnv = z.object({ CORE_ENV: z.enum(['test', 'real']), DATABASE_URL: z.string().min(1), AUTH_PEPPER: z.string().min(32).optional(), INVITE_LINK_BASE: z.string().url().default('https://www.obolo.life'), INVITE_LINK_DAYS: z.coerce.number().int().min(1).max(365).default(14) });
export function loadAdminConfig(env: NodeJS.ProcessEnv = process.env) {
  const parsed = AdminEnv.safeParse(env);
  if (!parsed.success) throw new Error(`Bad admin configuration: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  return parsed.data;
}
