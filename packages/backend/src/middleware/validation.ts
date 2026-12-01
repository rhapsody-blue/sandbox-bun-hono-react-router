import type { Context } from 'hono';
import { type SchemaIssue, toValidationIssues } from 'shared/validation';

type ValidationResult = {
  readonly success: boolean;
  readonly error?: readonly SchemaIssue[];
};

/**
 * Validation hook for `hono-openapi`'s `validator()`.
 *
 * Replaces the default 400 body (which echoes the submitted data) with the
 * `ValidationError` shape from `openapi/openapi.yaml`.
 */
export function validationHook(result: ValidationResult, c: Context) {
  if (result.success) {
    return;
  }

  return c.json(
    {
      error: 'Request validation failed',
      issues: toValidationIssues(result.error ?? []),
    },
    400,
  );
}
