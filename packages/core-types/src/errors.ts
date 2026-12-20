import { z } from 'zod';

/** stable error codes (CORE-DESIGN §2); the web branches on `code`, never on `message` */
export const ERROR_CODES = [
  'UNAUTHENTICATED',
  'ACCOUNT_DELETED',
  'ACCOUNT_SUSPENDED',
  'BAD_REQUEST',
  'NOT_FOUND',
  'FRIENDS_ONLY',
  'PLANET_NOT_OPEN',
  'AGE_RESTRICTED',
  'STALE_VERSION',
  'PRECONDITION_REQUIRED',
  'UPSTREAM_UNAVAILABLE',
  'INTERNAL',
  // later milestones (reserved so the web can already map them)
  'FOR_SALE',
  'NOT_ENOUGH_BALANCE',
  'ALREADY_OWNED',
  'OWN_WORK',
  'MONTH_CAP',
  'MANA_SHORT',
  'BAD_MEDIA_PRESET',
  'FILE_TOO_LARGE',
  'STEP_UP_REQUIRED',
  'PLAZA_FULL',
  // chat (MC)
  'RATE_LIMITED',
  'IDEMPOTENCY_CONFLICT',
  'FORBIDDEN',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ApiErrorBody = z.object({ code: z.enum(ERROR_CODES), message: z.string() });
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;

/** HTTP status of each code the M1 API can return */
export const ERROR_STATUS: Partial<Record<ErrorCode, number>> = {
  UNAUTHENTICATED: 401,
  ACCOUNT_DELETED: 401,
  ACCOUNT_SUSPENDED: 403,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  FRIENDS_ONLY: 403,
  PLANET_NOT_OPEN: 404,
  AGE_RESTRICTED: 403,
  STALE_VERSION: 409,
  PRECONDITION_REQUIRED: 428,
  UPSTREAM_UNAVAILABLE: 503,
  INTERNAL: 500,
  RATE_LIMITED: 429,
  IDEMPOTENCY_CONFLICT: 409,
  FORBIDDEN: 403,
};
