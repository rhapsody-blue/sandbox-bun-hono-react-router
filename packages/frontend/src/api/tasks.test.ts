import { describe, expect, it, mock } from 'bun:test';
import { HttpResponse, http } from 'msw/http';
import { createTestNetwork } from '../../test-setup';
import { ApiError } from '../lib/errors';
import { onSessionExpired } from '../lib/session';
import { createTask, deleteTask, fetchTasks } from './tasks';
import {
  createTaskMockHandler,
  getTasksMockHandler,
  getTasksMockHandlers,
} from './tasks.msw';

const network = createTestNetwork(getTasksMockHandlers());

describe('task API client', () => {
  it('reports an expired session when the API responds with 401', async () => {
    network.use(
      getTasksMockHandler({
        status: 401,
        body: { error: 'Invalid or expired access token' },
      }),
    );
    const listener = mock(() => {});
    const unsubscribe = onSessionExpired(listener);

    try {
      const error = await fetchTasks().catch((caught) => caught);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({
        status: 401,
        message: 'Invalid or expired access token',
      });
      expect(listener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });

  it('keeps validation issues from 400 responses', async () => {
    const issues = [{ path: 'title', message: 'Title is required' }];
    network.use(
      createTaskMockHandler({
        status: 400,
        body: { error: 'Request validation failed', issues },
      }),
    );

    const error = await createTask({ title: '' }).catch((caught) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 400,
      message: 'Request validation failed',
      issues,
    });
  });

  it('falls back to the status when an error response is not JSON', async () => {
    network.use(
      http.get(
        '*/api/tasks',
        () => new HttpResponse('Bad gateway', { status: 502 }),
      ),
    );

    const error = await fetchTasks().catch((caught) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 502,
      message: 'Request failed (502)',
      issues: [],
    });
  });

  it('resolves to undefined for 204 responses', async () => {
    expect(await deleteTask('task-1')).toBeUndefined();
  });
});
