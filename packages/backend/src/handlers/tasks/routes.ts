import { Hono } from 'hono';
import { type AuthEnv, authenticate } from '../../middleware/auth';
import {
  createTaskHandlers,
  deleteTaskHandlers,
  getTaskHandlers,
  listTasksHandlers,
  updateTaskHandlers,
} from './handlers';

/**
 * Task routes, mounted at `/api/tasks` by `createApp`. Keep the routes chained
 * so their types are preserved in `TaskRoutes`.
 */
export const taskRoutes = new Hono<AuthEnv>()
  .use('*', authenticate)
  .get('/', ...listTasksHandlers)
  .post('/', ...createTaskHandlers)
  .get('/:id', ...getTaskHandlers)
  .put('/:id', ...updateTaskHandlers)
  .delete('/:id', ...deleteTaskHandlers);

export type TaskRoutes = typeof taskRoutes;
