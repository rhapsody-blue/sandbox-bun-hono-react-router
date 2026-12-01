import { ArrowLeft, Check } from 'lucide-react';
import { type FormEvent, type ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { CreateTaskBody, UpdateTaskBody } from 'shared/tasks';
import { validate } from 'shared/validation';
import {
  TASK_STATUSES,
  TASK_TITLE_MAX_LENGTH,
  type TaskStatus,
} from '@/api/tasks';
import { useCreateTask, useTask, useUpdateTask } from '@/api/tasks.hooks';
import { ErrorMessage } from '@/components/error-message';
import { PageContent } from '@/components/page-content';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { assertValid, getFieldError, isRetryableError } from '@/lib/errors';
import { TaskQueryFallback } from '@/pages/tasks/components/task-query-fallback';
import { TASK_STATUS_LABELS } from '@/pages/tasks/task-status';

type TaskFormValues = {
  title: string;
  description: string;
  status: TaskStatus;
};

/** Page frame shared by the create and edit screens. */
function TaskFormPage({
  backTo,
  backLabel,
  heading,
  subheading,
  notice,
  children,
}: {
  backTo: string;
  backLabel: string;
  heading: string;
  subheading: string;
  notice?: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageContent narrow>
      <Link
        className="mb-6 inline-flex items-center gap-2 text-xs text-muted-foreground hover:text-primary"
        to={backTo}
      >
        <ArrowLeft size={16} /> {backLabel}
      </Link>
      {notice}
      <div className="mb-5">
        <div className="mb-2 text-[10px] font-bold tracking-[1.25px] text-muted-foreground">
          TASK DETAILS
        </div>
        <h1 className="mb-1.5 font-heading text-[28px] font-bold tracking-tight text-foreground max-md:text-2xl">
          {heading}
        </h1>
        <p className="m-0 text-xs text-muted-foreground">{subheading}</p>
      </div>
      <Card className="gap-0 rounded-xl p-6 shadow-sm ring-1 ring-foreground/5 max-md:p-4">
        {children}
      </Card>
    </PageContent>
  );
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p className="font-normal text-destructive" id={id}>
      {message}
    </p>
  );
}

/**
 * Task form fields. The form owns its state, initialized once from
 * `initialValues`; render it with a `key` to reset it for another task.
 * Submitted values have their title and description trimmed. `onSubmit`
 * validates the request body with the shared schema; field issues it throws
 * as `RequestValidationError` are shown next to their fields like API issues.
 */
function TaskFormFields({
  initialValues,
  showStatus = false,
  saving,
  submitLabel,
  cancelTo,
  onSubmit,
}: {
  initialValues: TaskFormValues;
  showStatus?: boolean;
  saving: boolean;
  submitLabel: string;
  cancelTo: string;
  onSubmit: (values: TaskFormValues) => Promise<void>;
}) {
  const [title, setTitle] = useState(initialValues.title);
  const [description, setDescription] = useState(initialValues.description);
  const [status, setStatus] = useState(initialValues.status);
  const [submitError, setSubmitError] = useState<unknown>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitError(null);
    try {
      await onSubmit({
        title: title.trim(),
        description: description.trim(),
        status,
      });
    } catch (error) {
      setSubmitError(error);
    }
  }

  const errorMessage =
    submitError instanceof Error
      ? submitError.message
      : submitError
        ? 'Unable to save this task.'
        : '';
  const titleError = getFieldError(submitError, 'title');
  const descriptionError = getFieldError(submitError, 'description');

  return (
    <form className="grid gap-5" onSubmit={(event) => void handleSubmit(event)}>
      {errorMessage && <ErrorMessage message={errorMessage} />}
      <div className="grid gap-2 text-xs font-semibold text-foreground/80">
        <label htmlFor="task-title">
          Task name <span className="text-rose-600">*</span>
        </label>
        <Input
          id="task-title"
          aria-describedby={titleError ? 'task-title-error' : undefined}
          aria-invalid={titleError ? true : undefined}
          maxLength={TASK_TITLE_MAX_LENGTH}
          placeholder="e.g. Prepare project proposal"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
        />
        <FieldError id="task-title-error" message={titleError} />
      </div>
      <div className="grid gap-2 text-xs font-semibold text-foreground/80">
        <label htmlFor="task-description">
          Description{' '}
          <span className="ml-1 text-[11px] font-normal text-muted-foreground">
            Optional
          </span>
        </label>
        <Textarea
          id="task-description"
          aria-describedby={
            descriptionError ? 'task-description-error' : undefined
          }
          aria-invalid={descriptionError ? true : undefined}
          className="min-h-28 resize-y text-sm"
          placeholder="Add a few details to help you get started..."
          rows={5}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <FieldError id="task-description-error" message={descriptionError} />
      </div>
      {showStatus && (
        <div className="grid gap-2 text-xs font-semibold text-foreground/80">
          <span>Status</span>
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as TaskStatus)}
          >
            <SelectTrigger aria-label="Status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {TASK_STATUS_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="flex items-center justify-between gap-4 border-t pt-4 text-[10px] text-muted-foreground max-sm:items-start max-sm:flex-col">
        <span>
          <span className="text-rose-600">*</span> Required field
        </span>
        <div className="flex items-center gap-2 self-end">
          <Button asChild variant="outline" className="h-9 text-xs">
            <Link to={cancelTo}>Cancel</Link>
          </Button>
          <Button className="h-9 gap-2 text-xs" type="submit" disabled={saving}>
            <Check size={17} /> {saving ? 'Saving…' : submitLabel}
          </Button>
        </div>
      </div>
    </form>
  );
}

function TaskCreate() {
  const navigate = useNavigate();
  const { createTask, isCreating } = useCreateTask();

  return (
    <TaskFormPage
      backTo="/"
      backLabel="Back to tasks"
      heading="Create a task"
      subheading="Write it down, then make it happen."
    >
      <TaskFormFields
        initialValues={{ title: '', description: '', status: 'TODO' }}
        saving={isCreating}
        submitLabel="Create task"
        cancelTo="/"
        onSubmit={async ({ title, description }) => {
          // Omit an empty description so the task is stored without one.
          const body = assertValid(
            validate(
              CreateTaskBody,
              description ? { title, description } : { title },
            ),
          );
          await createTask(body);
          navigate('/');
        }}
      />
    </TaskFormPage>
  );
}

function TaskEdit({ taskId }: { taskId: string }) {
  const navigate = useNavigate();
  const {
    data: task,
    error,
    isLoading,
    isValidating,
    mutate,
  } = useTask(taskId);
  const { updateTask, isUpdating } = useUpdateTask(taskId);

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
    <TaskFormPage
      backTo={`/tasks/${taskId}`}
      backLabel="Back to task"
      heading="Edit task"
      subheading="Make changes to keep things up to date."
      notice={
        error && (
          <div className="mb-4">
            <ErrorMessage
              message={error.message}
              onRetry={
                isRetryableError(error) ? () => void mutate() : undefined
              }
              retrying={isValidating}
            />
          </div>
        )
      }
    >
      <TaskFormFields
        key={task.id}
        initialValues={{
          title: task.title,
          description: task.description ?? '',
          status: task.status,
        }}
        showStatus
        saving={isUpdating}
        submitLabel="Save changes"
        cancelTo={`/tasks/${taskId}`}
        onSubmit={async ({ title, description, status }) => {
          // Clearing the description removes it instead of storing "".
          const body = assertValid(
            validate(UpdateTaskBody, {
              title,
              description: description || null,
              status,
            }),
          );
          await updateTask(body);
          navigate('/');
        }}
      />
    </TaskFormPage>
  );
}

export { TaskCreate, TaskEdit };
