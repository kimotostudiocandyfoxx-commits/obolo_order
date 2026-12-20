import { ERROR_STATUS, type ErrorCode } from '@obolo/core-types';

/** an error with a stable code; the HTTP status comes from the code */
export class CoreError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, message?: string, status?: number) {
    super(message ?? code);
    this.status = status ?? ERROR_STATUS[code] ?? 500;
  }
}
export const notFound = (what = 'Not found') => new CoreError('NOT_FOUND', what);
