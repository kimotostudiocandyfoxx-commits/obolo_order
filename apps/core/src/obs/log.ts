import { createHash } from 'node:crypto';
import type { FastifyServerOptions } from 'fastify';
import type { CoreConfig } from '../config';

/** a short stable prefix of a user id for logs: never the id itself, never a name or an e-mail */
export const userPrefix = (userId: string): string => createHash('sha256').update(userId).digest('hex').slice(0, 8);

/** pino options: JSON lines, CORE_ENV and git SHA in every line, credentials redacted */
export function loggerOptions(cfg: Pick<CoreConfig, 'LOG_LEVEL' | 'CORE_ENV' | 'GIT_SHA'>): NonNullable<FastifyServerOptions['logger']> {
  return {
    level: cfg.LOG_LEVEL,
    base: { env: cfg.CORE_ENV, sha: cfg.GIT_SHA },
    redact: { paths: ['req.headers.authorization', 'req.headers["x-dev-user"]', 'req.headers.cookie'], censor: '[redacted]' },
    // pino's default epoch time stays; Cloud Logging reads `level` as a number or label (labels here)
    formatters: { level: (label) => ({ level: label }) },
  };
}

export const REQUEST_ID_RE = /^[A-Za-z0-9-]{8,64}$/;
