import { z } from 'zod';
import { TASK_STATUSES, TASK_TITLE_MAX_LENGTH } from './task-constants';

// Task API schemas shared by the backend (request validation and response
// serialization) and the frontend (form validation and types). Schema names
// follow the components and operations in `openapi/openapi.yaml`; keep them
// aligned with the contract by hand.

export const TaskStatus = z.enum(TASK_STATUSES);

// Surrounding whitespace is removed before the length checks, so a title that
// contains only whitespace is rejected.
export const TaskTitle = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(
    TASK_TITLE_MAX_LENGTH,
    `Title must be ${TASK_TITLE_MAX_LENGTH} characters or fewer`,
  );

// createTask request body
export const CreateTaskBody = z.object({
  title: TaskTitle,
  description: z.string().optional(),
});

// updateTask request body
export const UpdateTaskBody = z.object({
  title: TaskTitle.optional(),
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

export type CreateTaskBody = z.input<typeof CreateTaskBody>;
export type UpdateTaskBody = z.input<typeof UpdateTaskBody>;
export type TaskResponse = z.output<typeof TaskResponse>;
export type ErrorResponse = z.output<typeof ErrorResponse>;
export type ValidationErrorResponse = z.output<typeof ValidationErrorResponse>;
