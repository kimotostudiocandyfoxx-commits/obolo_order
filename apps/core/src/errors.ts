import { ERROR_STATUS, type ErrorCode } from '@obolo/core-types';

/** an error with a stable code; the HTTP status comes from the code */
export class CoreError extends Error {
  readonly status: number;
  /** `details` = which field and a stable reason code (profile); sent as `details` in the error body */
  constructor(readonly code: ErrorCode, message?: string, status?: number, readonly details?: { field: string; reason: string }) {
    super(message ?? code);
    this.status = status ?? ERROR_STATUS[code] ?? 500;
  }
}
export const notFound = (what = 'Not found') => new CoreError('NOT_FOUND', what);
