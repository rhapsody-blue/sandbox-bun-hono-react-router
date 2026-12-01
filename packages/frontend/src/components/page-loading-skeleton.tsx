import { PageContent } from '@/components/page-content';
import { Skeleton } from '@/components/ui/skeleton';

const skeletonRows = ['task-1', 'task-2', 'task-3', 'task-4', 'task-5'];

/** Page content placeholder shown inside the sidebar layout while loading. */
function PageLoadingSkeleton() {
  return (
    <div role="status" aria-busy="true">
      <PageContent>
        <div className="mb-6 flex items-center justify-between gap-4">
          <div className="grid gap-2">
            <Skeleton className="h-7 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="overflow-hidden rounded-lg bg-card p-5 shadow-sm ring-1 ring-foreground/5">
          <div className="mb-4 flex items-center gap-4 border-b pb-3">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="grid gap-4">
            {skeletonRows.map((row) => (
              <div
                className="flex items-center justify-between gap-4"
                key={row}
              >
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </div>
        </div>
      </PageContent>
      <span className="sr-only">Loading page</span>
    </div>
  );
}

export { PageLoadingSkeleton };
