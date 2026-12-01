import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider, useParams } from 'react-router';
import { SWRConfig } from 'swr';
import './index.css';
import { AuthProvider } from './components/auth-provider';
import { RouteErrorBoundary } from './components/route-error-boundary';
import { AppLayout } from './layout/app-layout';
import { swrConfig } from './lib/swr-config';
import { NotFound } from './pages/not-found';

const TaskDetail = React.lazy(async () => ({
  default: (await import('./pages/tasks/detail')).TaskDetail,
}));
const TaskCreate = React.lazy(async () => ({
  default: (await import('./pages/tasks/form')).TaskCreate,
}));
const TaskEdit = React.lazy(async () => ({
  default: (await import('./pages/tasks/form')).TaskEdit,
}));
const TaskList = React.lazy(async () => ({
  default: (await import('./pages/tasks/list')).TaskList,
}));

function useTaskIdParam() {
  const { id } = useParams();
  if (!id) {
    throw new Error('Missing task ID route parameter');
  }
  return id;
}

function TaskDetailRoute() {
  const id = useTaskIdParam();
  return <TaskDetail key={id} taskId={id} />;
}

function TaskEditRoute() {
  const id = useTaskIdParam();
  return <TaskEdit key={id} taskId={id} />;
}

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    // Fallback for errors in the layout itself.
    errorElement: <RouteErrorBoundary />,
    children: [
      {
        // Page errors render inside the sidebar layout.
        errorElement: <RouteErrorBoundary />,
        children: [
          {
            index: true,
            element: <TaskList />,
          },
          {
            path: 'tasks/new',
            element: <TaskCreate />,
          },
          {
            path: 'tasks/:id',
            element: <TaskDetailRoute />,
          },
          {
            path: 'tasks/:id/edit',
            element: <TaskEditRoute />,
          },
          {
            path: '*',
            element: <NotFound />,
          },
        ],
      },
    ],
  },
]);

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <AuthProvider>
      <SWRConfig value={swrConfig}>
        <RouterProvider router={router} />
      </SWRConfig>
    </AuthProvider>
  </React.StrictMode>,
);
