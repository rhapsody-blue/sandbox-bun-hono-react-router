import type { ValidationIssue, ValidationResult } from 'shared/validation';

export type { ValidationIssue };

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

/**
 * A request body that failed client-side validation with a shared schema.
 * Its `issues` have the same shape as the API's validation errors.
 */
export class RequestValidationError extends Error {
  constructor(readonly issues: readonly ValidationIssue[]) {
    super('Please correct the highlighted fields.');
    this.name = 'RequestValidationError';
  }
}

/**
 * Returns the validated data, or throws a `RequestValidationError` with the
 * issues of a failed validation.
 */
export function assertValid<T>(result: ValidationResult<T>): T {
  if (!result.success) {
    throw new RequestValidationError(result.issues);
  }
  return result.data;
}

export const SESSION_EXPIRED_MESSAGE =
  'Your session has expired. Please log in again.';

export function isRetryableError(error: unknown) {
  return error instanceof ApiError
    ? error.status >= 500
    : error instanceof TypeError;
}

/**
 * Returns the message of the first validation issue reported for `path`, by
 * either the API or client-side validation.
 */
export function getFieldError(error: unknown, path: string) {
  if (!(error instanceof ApiError || error instanceof RequestValidationError)) {
    return undefined;
  }
  return error.issues.find((issue) => issue.path === path)?.message;
}
