export type ValidationIssue = {
  path: string;
  message: string;
};

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly issues: readonly ValidationIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const SESSION_EXPIRED_MESSAGE =
  'Your session has expired. Please log in again.';

export function isRetryableError(error: unknown) {
  return error instanceof ApiError
    ? error.status >= 500
    : error instanceof TypeError;
}

/**
 * Returns the message of the first validation issue reported for `path`.
 */
export function getFieldError(error: unknown, path: string) {
  if (!(error instanceof ApiError)) {
    return undefined;
  }
  return error.issues.find((issue) => issue.path === path)?.message;
}
