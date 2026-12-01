import { z } from 'zod';

// Schema names follow the operations in `openapi/openapi.yaml`.

export const TASK_TITLE_MAX_LENGTH = 200;

export const TaskStatus = z.enum(['TODO', 'IN_PROGRESS', 'DONE']);

// Path parameters shared by getTask, updateTask, and deleteTask
export const TaskIdParams = z.object({
  id: z.string(),
});

// createTask request body
export const CreateTaskBody = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(TASK_TITLE_MAX_LENGTH, 'Title must be 200 characters or fewer'),
  description: z.string().optional(),
});

// updateTask request body
export const UpdateTaskBody = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(TASK_TITLE_MAX_LENGTH, 'Title must be 200 characters or fewer')
    .optional(),
  description: z.string().nullable().optional(),
  status: TaskStatus.optional(),
});

// Task response body. Parsing a value with this schema drops every field that
// is not listed here, so new database columns are never exposed implicitly.
export const TaskResponse = z.object({
  id: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: TaskStatus,
  priority: z.string(),
  dueDate: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

// listTasks response body
export const ListTasksResponse = z.array(TaskResponse);

// Error response body
export const ErrorResponse = z.object({
  error: z.string(),
});

// Request validation error response body
export const ValidationErrorResponse = ErrorResponse.extend({
  issues: z.array(
    z.object({
      path: z.string(),
      message: z.string(),
    }),
  ),
});

export type TaskIdParams = z.infer<typeof TaskIdParams>;
export type TaskResponse = z.infer<typeof TaskResponse>;
export type ValidationErrorResponse = z.infer<typeof ValidationErrorResponse>;
