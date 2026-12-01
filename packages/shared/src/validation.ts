import type { z } from 'zod';

/** A field-level validation error, as in the contract's `ValidationError`. */
export type ValidationIssue = {
  path: string;
  message: string;
};

/**
 * Issue shape produced by zod and by Standard Schema validators (such as the
 * result passed to `hono-openapi`'s validation hook).
 */
export type SchemaIssue = {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
};

export type ValidationResult<T> =
  | { success: true; data: T }
  | { success: false; issues: ValidationIssue[] };

function formatIssuePath(path: SchemaIssue['path']) {
  return (path ?? [])
    .map((segment) =>
      String(typeof segment === 'object' ? segment.key : segment),
    )
    .join('.');
}

/**
 * Converts schema issues into `ValidationIssue`s with dot-separated paths
 * (empty for the whole value), matching the API's 400 response body.
 */
export function toValidationIssues(
  issues: readonly SchemaIssue[],
): ValidationIssue[] {
  return issues.map((issue) => ({
    path: formatIssuePath(issue.path),
    message: issue.message,
  }));
}

/**
 * Validates `value` with `schema` and reports failures in the same
 * `ValidationIssue` shape that the API returns.
 */
export function validate<Schema extends z.ZodType>(
  schema: Schema,
  value: z.input<Schema>,
): ValidationResult<z.output<Schema>> {
  const result = schema.safeParse(value);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: toValidationIssues(result.error.issues) };
}
