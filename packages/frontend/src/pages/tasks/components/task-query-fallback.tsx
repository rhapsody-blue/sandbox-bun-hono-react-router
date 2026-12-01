import { ErrorMessage } from '@/components/error-message';
import { LoadingState } from '@/components/loading-state';
import { PageContent } from '@/components/page-content';
import { isRetryableError } from '@/lib/errors';

/**
 * Content shown while a single task has no data yet: loading, a failed
 * request (with retry for retryable errors), or a missing task.
 */
function TaskQueryFallback({
  isLoading,
  error,
  retrying,
  onRetry,
}: {
  isLoading: boolean;
  error: Error | undefined;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <PageContent>
      {isLoading ? (
        <LoadingState>Loading task…</LoadingState>
      ) : error ? (
        <ErrorMessage
          message={error.message}
          onRetry={isRetryableError(error) ? onRetry : undefined}
          retrying={retrying}
        />
      ) : (
        <ErrorMessage message="Task not found." />
      )}
    </PageContent>
  );
}

export { TaskQueryFallback };
