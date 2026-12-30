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
  // M2
  'ALREADY_POSTED',
  'QUOTA_EXCEEDED',
  'STATE_CONFLICT',
  // chat (MC)
  'RATE_LIMITED',
  'IDEMPOTENCY_CONFLICT',
  'FORBIDDEN',
  // profile
  'FEATURE_DISABLED',
  'NOT_IMPLEMENTED',
  // Bluena collect (stage 3A): the numbers are the owner's (888 folders, 8888 saved works, 8888 per folder); BAG_FULL = the member's bag is over what they pay for
  'FOLDER_LIMIT',
  'FOLDER_FULL',
  'SAVED_LIMIT',
  'BAG_FULL',
  'NOT_EMPTY',
  'SMART_FOLDER',
  'DUP_IN_FOLDER',
  // Saturn explore: a friend's record only for a mutual ダチ
  'NOT_FRIEND',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** `details` (optional, added with the profile): which field and why, as a stable reason code (e.g. field 'displayName', reason 'name_too_long') */
export const ApiErrorBody = z.object({ code: z.enum(ERROR_CODES), message: z.string(), details: z.object({ field: z.string(), reason: z.string() }).optional() });
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;

/** HTTP status of each code the M1 API can return */
export const ERROR_STATUS: Partial<Record<ErrorCode, number>> = {
  UNAUTHENTICATED: 401,
  ACCOUNT_DELETED: 401,
  ACCOUNT_SUSPENDED: 403,
  BAD_REQUEST: 400,
  NOT_FOUND: 404,
  FRIENDS_ONLY: 403,
  NOT_FRIEND: 403,
  PLANET_NOT_OPEN: 404,
  AGE_RESTRICTED: 403,
  STALE_VERSION: 409,
  PRECONDITION_REQUIRED: 428,
  UPSTREAM_UNAVAILABLE: 503,
  INTERNAL: 500,
  // M2 (money, media, posting)
  MANA_SHORT: 402,
  NOT_ENOUGH_BALANCE: 402,
  BAD_MEDIA_PRESET: 422,
  FILE_TOO_LARGE: 413,
  QUOTA_EXCEEDED: 413,
  PLAZA_FULL: 409,
  ALREADY_POSTED: 409,
  STATE_CONFLICT: 409,
  RATE_LIMITED: 429,
  IDEMPOTENCY_CONFLICT: 409,
  FORBIDDEN: 403,
  FEATURE_DISABLED: 403,
  NOT_IMPLEMENTED: 501,
  FOLDER_LIMIT: 409,
  FOLDER_FULL: 409,
  SAVED_LIMIT: 409,
  BAG_FULL: 409,
  NOT_EMPTY: 409,
  SMART_FOLDER: 403,
  DUP_IN_FOLDER: 409,
};
