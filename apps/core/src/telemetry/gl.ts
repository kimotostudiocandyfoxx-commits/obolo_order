import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { makeWindowLimiter } from '../auth/invites';
import { CoreError } from '../errors';

/**
 * 3D-failure telemetry (design/spec/moon-core/GL-TELEMETRY.md). POST /v1/telemetry/gl: NO login, NO cookie, NO database, NO migration.
 * It validates one tiny payload and writes ONE structured log line (`message: "gl_telemetry"`, the fields under `gl`) to stdout, which Cloud Run ships to Cloud Logging.
 * The share of devices that cannot open 3D is then counted by the documented query (scripts/cloud-logs/gl-summary.sh).
 *
 * Privacy: the schema is STRICT (an unknown field is a 400, so a user id / name can never ride along). Nothing about the caller is logged: no IP, no user agent, no headers.
 * The client address is used only for the rate limit, as a salted hash held in memory for one minute (the salt is random per process and never stored).
 */
export const GL_EVENTS = ['gl_unsupported', 'gl_init_fail', 'gl_context_lost', 'gl_asset_fail', 'gl_ok'] as const;
export const GL_UA = ['ios_safari', 'ios_other', 'android_chrome', 'android_other', 'desktop_chrome', 'desktop_safari', 'desktop_firefox', 'desktop_other', 'unknown'] as const;
/** the largest body we read (a real payload is ~300 bytes) */
export const GL_BODY_MAX = 2048;

/** the GPU name, reduced to plain characters: no e-mail / url / long digit runs (serials), at most 120 chars */
export function cleanRenderer(s: string): string {
  return s
    .replace(/\S*@\S*/g, ' ')
    .replace(/https?:\/\/\S*|www\.\S*/gi, ' ')
    .replace(/\d{8,}/g, ' ')
    .replace(/[^A-Za-z0-9 ().,:_/+\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
    .trim();
}

const Code = z.string().regex(/^[A-Za-z0-9_]{1,24}$/);
export const GlTelemetry = z.object({
  v: z.literal(1),
  event: z.enum(GL_EVENTS),
  reason: Code,
  screen: Code,
  /** device class + browser family (a family only: never the full user agent) */
  ua: z.enum(GL_UA),
  /** browser major version (iOS: the OS major); 0 = unknown */
  major: z.number().int().min(0).max(999),
  webgl1: z.boolean(),
  webgl2: z.boolean(),
  /** MAX_TEXTURE_SIZE; 0 = unknown */
  maxTex: z.number().int().min(0).max(131072),
  renderer: z.string().max(400).transform(cleanRenderer),
  /** the web build id (a git sha prefix) */
  build: z.string().regex(/^[A-Za-z0-9._-]{1,40}$/),
  /** random per tab session, made in the browser; links the events of one visit and nothing else */
  sid: z.string().regex(/^[a-z0-9]{12,32}$/),
}).strict();
export type GlTelemetryT = z.infer<typeof GlTelemetry>;

export interface GlTelemetryDeps {
  /** one client address may send this many per minute */
  perMinute: number;
  /** the whole service accepts at most this many per minute (a flood costs a bounded amount of log) */
  globalPerMinute: number;
  clock: () => Date;
}

export function registerGlTelemetryRoutes(app: FastifyInstance, d: GlTelemetryDeps): void {
  const salt = randomBytes(16);
  const now = () => d.clock().getTime();
  const perClient = makeWindowLimiter(d.perMinute, now);
  const overall = makeWindowLimiter(d.globalPerMinute, now);
  const who = (ip: string) => createHash('sha256').update(salt).update(ip).digest('hex').slice(0, 16);

  // text/plain is what navigator.sendBeacon sends without a CORS preflight; application/json (default parser) works as well
  app.post('/v1/telemetry/gl', { bodyLimit: GL_BODY_MAX }, async (req, reply) => {
    reply.header('cache-control', 'no-store');
    if (!perClient(who(req.ip || 'unknown')) || !overall('all')) throw new CoreError('RATE_LIMITED', 'Too many');
    let raw: unknown = req.body;
    if (typeof raw === 'string') {
      try { raw = JSON.parse(raw); } catch { throw new CoreError('BAD_REQUEST', 'Bad request'); }
    }
    const p = GlTelemetry.parse(raw);
    // the ONE line: Cloud Logging reads jsonPayload.message = "gl_telemetry" and jsonPayload.gl.*
    req.log.info({ gl: p }, 'gl_telemetry');
    return reply.status(204).send();
  });
}
