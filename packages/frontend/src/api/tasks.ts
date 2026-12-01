import { ApiError, type ValidationIssue } from '../lib/errors';
import { authClient } from '../lib/keycloak';
import { notifySessionExpired } from '../lib/session';

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_TITLE_MAX_LENGTH = 200;

export type Task = {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: string;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
};

export type TaskInput = {
  title: string;
  description?: string;
};

export type TaskUpdate = {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
};

type ErrorBody = {
  error?: string;
  issues?: ValidationIssue[];
};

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
