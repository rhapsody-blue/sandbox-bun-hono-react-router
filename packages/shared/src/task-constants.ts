// Task constants shared by the backend and frontend. This module must not
// import zod so that screens using only these values do not bundle it.

export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_TITLE_MAX_LENGTH = 200;
