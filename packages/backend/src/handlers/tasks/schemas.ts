import { z } from 'zod';

// Request and response schemas shared with the frontend live in the `shared`
// workspace. Only backend-specific schemas are defined here.
export {
  CreateTaskBody,
  ErrorResponse,
  ListTasksResponse,
  TaskResponse,
  TaskStatus,
  UpdateTaskBody,
  ValidationErrorResponse,
} from 'shared/tasks';

// Path parameters shared by getTask, updateTask, and deleteTask
export const TaskIdParams = z.object({
  id: z.string(),
});

export type TaskIdParams = z.infer<typeof TaskIdParams>;
