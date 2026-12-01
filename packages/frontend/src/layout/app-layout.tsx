import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { PageLoadingSkeleton } from '@/components/page-loading-skeleton';
import { SidebarLayout } from '@/layout/sidebar-layout';

/**
 * Layout route element: renders the sidebar once and suspends only the page
 * content while lazily loaded route screens are fetched.
 */
function AppLayout() {
  return (
    <SidebarLayout>
      <Suspense fallback={<PageLoadingSkeleton />}>
        <Outlet />
      </Suspense>
    </SidebarLayout>
  );
}

export { AppLayout };
