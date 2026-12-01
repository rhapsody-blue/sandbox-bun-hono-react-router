import type { TaskStatus } from '@/api/tasks';

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
};

export const TASK_STATUS_BADGE_STYLES: Record<TaskStatus, string> = {
  TODO: 'bg-secondary text-secondary-foreground',
  IN_PROGRESS: 'bg-orange-50 text-orange-700',
  DONE: 'bg-emerald-50 text-emerald-700',
};
