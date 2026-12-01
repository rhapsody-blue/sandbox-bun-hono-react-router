import type { Context } from 'hono';

type ValidationIssue = {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
};

type ValidationResult = {
  readonly success: boolean;
  readonly error?: readonly ValidationIssue[];
};

function formatIssuePath(path: ValidationIssue['path']) {
  return (path ?? [])
    .map((segment) =>
      String(typeof segment === 'object' ? segment.key : segment),
    )
    .join('.');
}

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
      issues: (result.error ?? []).map((issue) => ({
        path: formatIssuePath(issue.path),
        message: issue.message,
      })),
    },
    400,
  );
}
