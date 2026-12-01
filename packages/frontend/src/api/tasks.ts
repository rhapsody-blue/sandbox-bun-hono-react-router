import type {
  CreateTaskBody,
  ErrorResponse,
  TaskResponse,
  UpdateTaskBody,
  ValidationErrorResponse,
} from 'shared/tasks';
import { ApiError } from '../lib/errors';
import { authClient } from '../lib/keycloak';
import { notifySessionExpired } from '../lib/session';

// Task constants and types come from the schemas shared with the backend.
// Importing only types here keeps zod out of every screen but the task form.
export {
  TASK_STATUSES,
  TASK_TITLE_MAX_LENGTH,
  type TaskStatus,
} from 'shared/task-constants';

export type Task = TaskResponse;
export type TaskInput = CreateTaskBody;
export type TaskUpdate = UpdateTaskBody;

type ErrorBody = Partial<ErrorResponse & ValidationErrorResponse>;

const apiBaseUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const accessToken = await authClient.getAccessToken();
  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...init,
    headers: {
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (response.status === 401) {
    notifySessionExpired();
  }

  if (!response.ok) {
    let body: ErrorBody = {};
    try {
      body = await response.json();
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new ApiError(
      body.error ?? `Request failed (${response.status})`,
      response.status,
      body.issues,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return response.json() as Promise<T>;
}

export const fetchTasks = () => request<Task[]>('/tasks');
export const fetchTask = (id: string) =>
  request<Task>(`/tasks/${encodeURIComponent(id)}`);

export const createTask = (task: TaskInput) =>
  request<Task>('/tasks', {
    method: 'POST',
    body: JSON.stringify(task),
  });

export const updateTask = (id: string, task: TaskUpdate) =>
  request<Task>(`/tasks/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(task),
  });

export const deleteTask = (id: string) =>
  request<void>(`/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
