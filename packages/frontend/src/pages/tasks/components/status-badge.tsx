import { cn } from 'cn';
import type { TaskStatus } from '@/api/tasks';
import { Badge } from '@/components/ui/badge';
import {
  TASK_STATUS_BADGE_STYLES,
  TASK_STATUS_LABELS,
} from '@/pages/tasks/task-status';

function StatusBadge({ status }: { status: TaskStatus }) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        'border-0 px-2 py-1 text-[10px]',
        TASK_STATUS_BADGE_STYLES[status],
      )}
    >
      {TASK_STATUS_LABELS[status]}
    </Badge>
  );
}

export { StatusBadge };
