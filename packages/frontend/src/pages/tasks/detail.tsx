import { ArrowLeft, Trash2 } from 'lucide-react';
import { type MouseEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDeleteTask, useTask } from '@/api/tasks.hooks';
import { ErrorMessage } from '@/components/error-message';
import { PageContent } from '@/components/page-content';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { isRetryableError } from '@/lib/errors';
import { StatusBadge } from '@/pages/tasks/components/status-badge';
import { TaskQueryFallback } from '@/pages/tasks/components/task-query-fallback';

function TaskDetail({ taskId }: { taskId: string }) {
  const navigate = useNavigate();
  const {
    data: task,
    error,
    isLoading,
    isValidating,
    mutate,
  } = useTask(taskId);
  const { deleteTask, isDeleting } = useDeleteTask();
  const [deleteError, setDeleteError] = useState('');
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  async function handleDelete(event: MouseEvent<HTMLButtonElement>) {
    // Keep the dialog open, with its buttons disabled, until the request ends.
    event.preventDefault();
    if (!task || isDeleting) return;
    try {
      await deleteTask(task.id);
      navigate('/');
    } catch (caughtError) {
      setDeleteError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Unable to delete this task.',
      );
      setIsDeleteDialogOpen(false);
    }
  }

  if (!task) {
    return (
      <TaskQueryFallback
        isLoading={isLoading}
        error={error}
        retrying={isValidating}
        onRetry={() => void mutate()}
      />
    );
  }

  return (
    <PageContent narrow>
      <Link
        className="mb-6 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-primary"
        to="/"
      >
        <ArrowLeft size={16} /> Back to tasks
      </Link>
      {deleteError && (
        <div className="mb-4">
          <ErrorMessage message={deleteError} />
        </div>
      )}
      {error && (
        <div className="mb-4">
          <ErrorMessage
            message={error.message}
            onRetry={isRetryableError(error) ? () => void mutate() : undefined}
            retrying={isValidating}
          />
        </div>
      )}
      <Card className="gap-0 rounded-xl p-7 shadow-sm ring-1 ring-foreground/5 max-md:p-5">
        <div className="mb-5 flex items-center gap-3">
          <StatusBadge status={task.status} />
        </div>
        <h1 className="mb-3 break-words font-heading text-[28px] font-bold tracking-tight text-foreground max-md:text-2xl">
          {task.title}
        </h1>
        <p className="mb-6 min-h-10 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
          {task.description || 'No description has been added.'}
        </p>
        <div className="flex justify-end gap-2 border-t pt-5">
          <Button
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            variant="outline"
            type="button"
            disabled={isDeleting}
            onClick={() => {
              setDeleteError('');
              setIsDeleteDialogOpen(true);
            }}
          >
            <Trash2 size={16} /> Delete
          </Button>
          <Button asChild className="text-xs">
            <Link to={`/tasks/${task.id}/edit`}>Edit task</Link>
          </Button>
        </div>
      </Card>
      <AlertDialog
        open={isDeleteDialogOpen}
        onOpenChange={(open) => {
          if (!isDeleting) setIsDeleteDialogOpen(open);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete task?</AlertDialogTitle>
            <AlertDialogDescription>
              Delete "{task.title}"? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              aria-disabled={isDeleting}
              className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              // Not `disabled`: disabling a focused dialog button breaks the focus trap.
              // `handleDelete` and `onOpenChange` ignore clicks while pending.
              aria-disabled={isDeleting}
              className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
              onClick={(event) => void handleDelete(event)}
            >
              {isDeleting ? 'Deleting…' : 'Delete task'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </PageContent>
  );
}

export { TaskDetail };
