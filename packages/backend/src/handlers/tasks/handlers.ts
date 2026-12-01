import { createFactory, createMiddleware } from 'hono/factory';
import { validator } from 'hono-openapi';
import { Prisma, type Task } from '../../../node_modules/.prisma/client';
import type { AuthorizationAction } from '../../authz/authorization';
import type { AuthEnv } from '../../middleware/auth';
import { validationHook } from '../../middleware/validation';
import {
  CreateTaskBody,
  TaskIdParams,
  TaskResponse,
  UpdateTaskBody,
} from './schemas';

type TaskEnv = {
  Variables: AuthEnv['Variables'] & {
    task: Task;
  };
};

const factory = createFactory<AuthEnv>();

function isRecordNotFoundError(error: unknown) {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

/**
 * Converts a database task into the public response shape. Only fields
 * declared in `TaskResponse` are returned; everything else (such as
 * `ownerId`) is dropped.
 */
function toTaskResponse(task: Task): TaskResponse {
  return TaskResponse.parse({
    ...task,
    dueDate: task.dueDate?.toISOString() ?? null,
    createdAt: task.createdAt.toISOString(),
    updatedAt: task.updatedAt.toISOString(),
  });
}

/**
 * Loads the task identified by the validated `id` path parameter and checks
 * that the current user may perform `action` on it. Responds with 404 both
 * when the task does not exist and when access is denied, so task IDs owned by
 * other users are not disclosed. Must run after `validator('param',
 * TaskIdParams)`.
 */
function loadAuthorizedTask(action: AuthorizationAction) {
  return createMiddleware<TaskEnv, string, { out: { param: TaskIdParams } }>(
    async (c, next) => {
      const { id } = c.req.valid('param');
      const { id: subject } = c.get('user');
      const { prisma, canAccess } = c.get('deps');
      const task = await prisma.task.findUnique({ where: { id } });
      if (
        !task ||
        !(await canAccess(
          subject,
          { type: 'task', ownerId: task.ownerId },
          action,
        ))
      ) {
        return c.json({ error: 'Task not found' }, 404);
      }

      c.set('task', task);
      await next();
    },
  );
}

const validateTaskIdParams = validator('param', TaskIdParams, validationHook);

export const listTasksHandlers = factory.createHandlers(async (c) => {
  const { id: subject } = c.get('user');
  const { prisma, canAccess } = c.get('deps');
  const anyTask = { type: 'task' } as const;
  const ownedTask = { type: 'task', ownerId: subject } as const;

  // Policies are scoped either to any task or to the subject's own tasks, so
  // four checks decide the visible set without evaluating each task.
  const canListAny = await canAccess(subject, anyTask, 'list');
  const canListOwned = await canAccess(subject, ownedTask, 'list');
  if (!canListAny && !canListOwned) {
    return c.json({ error: 'Forbidden' }, 403);
  }

  const canReadAny = await canAccess(subject, anyTask, 'read');
  const canReadOwned = await canAccess(subject, ownedTask, 'read');
  if (!canReadAny && !canReadOwned) {
    return c.json([], 200);
  }

  const tasks = await prisma.task.findMany({
    ...(canListAny && canReadAny ? {} : { where: { ownerId: subject } }),
    orderBy: { createdAt: 'desc' },
  });
  return c.json(tasks.map(toTaskResponse), 200);
});

export const getTaskHandlers = factory.createHandlers(
  validateTaskIdParams,
  loadAuthorizedTask('read'),
  async (c) => {
    return c.json(toTaskResponse(c.get('task')), 200);
  },
);

export const createTaskHandlers = factory.createHandlers(
  validator('json', CreateTaskBody, validationHook),
  async (c) => {
    const body = c.req.valid('json');
    const { id: ownerId } = c.get('user');
    const { prisma, canAccess } = c.get('deps');
    if (!(await canAccess(ownerId, { type: 'task', ownerId }, 'create'))) {
      return c.json({ error: 'Forbidden' }, 403);
    }

    const task = await prisma.task.create({
      data: {
        ownerId,
        title: body.title,
        description: body.description ?? null,
      },
    });
    return c.json(toTaskResponse(task), 201);
  },
);

export const updateTaskHandlers = factory.createHandlers(
  validateTaskIdParams,
  validator('json', UpdateTaskBody, validationHook),
  loadAuthorizedTask('update'),
  async (c) => {
    const body = c.req.valid('json');
    const { id, ownerId } = c.get('task');
    const { prisma } = c.get('deps');

    try {
      const task = await prisma.task.update({
        where: { id, ownerId },
        data: body,
      });
      return c.json(toTaskResponse(task), 200);
    } catch (error) {
      if (!isRecordNotFoundError(error)) {
        throw error;
      }
      return c.json({ error: 'Task not found' }, 404);
    }
  },
);

export const deleteTaskHandlers = factory.createHandlers(
  validateTaskIdParams,
  loadAuthorizedTask('delete'),
  async (c) => {
    const { id, ownerId } = c.get('task');
    const { prisma } = c.get('deps');

    try {
      await prisma.task.delete({ where: { id, ownerId } });
      return c.body(null, 204);
    } catch (error) {
      if (!isRecordNotFoundError(error)) {
        throw error;
      }
      return c.json({ error: 'Task not found' }, 404);
    }
  },
);
