import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type Mock,
  mock,
  spyOn,
} from 'bun:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { Prisma } from '../../../node_modules/.prisma/client';
import { createApp } from '../../app';
import type { AppDeps } from '../../deps';
import { logger } from '../../lib/logger';

const issuer = 'https://issuer.example.test/realms/task-app';
const audience = 'task-api';
const { privateKey, publicKey } = await generateKeyPair('RS256');
const publicJwk = await exportJWK(publicKey);
publicJwk.kid = 'test-key';
publicJwk.alg = 'RS256';
publicJwk.use = 'sig';
const jwks = createLocalJWKSet({ keys: [publicJwk] });

const mockTask = {
  id: 'task-1',
  ownerId: 'user-1',
  title: 'Test Task',
  description: 'A test task',
  status: 'TODO',
  priority: 'MEDIUM',
  dueDate: null,
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
  updatedAt: new Date('2024-01-01T00:00:00.000Z'),
};

const serializedMockTask = {
  id: 'task-1',
  title: 'Test Task',
  description: 'A test task',
  status: 'TODO',
  priority: 'MEDIUM',
  dueDate: null,
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

function createTaskStore() {
  return {
    findMany: mock(async (_args?: unknown) => [mockTask]),
    findUnique: mock(
      async (_args?: unknown): Promise<typeof mockTask | null> => mockTask,
    ),
    create: mock(async (_args?: unknown) => mockTask),
    update: mock(async (_args?: unknown) => mockTask),
    delete: mock(async (_args?: unknown) => mockTask),
  };
}

let taskStore: ReturnType<typeof createTaskStore>;
let canAccess: Mock<AppDeps['canAccess']>;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  taskStore = createTaskStore();
  canAccess = mock<AppDeps['canAccess']>(
    async (subject, resource) => resource.ownerId === subject,
  );
  app = createApp({
    prisma: { task: taskStore } as unknown as AppDeps['prisma'],
    canAccess,
    jwks,
    issuer,
    audience,
  });
});

afterEach(() => {
  mock.restore();
});

async function tokenFor(subject = 'user-1', tokenAudience = audience) {
  return new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
    .setIssuer(issuer)
    .setAudience(tokenAudience)
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

async function request(
  path: string,
  init: RequestInit = {},
  subject = 'user-1',
) {
  const headers = new Headers(init.headers);
  if (!headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${await tokenFor(subject)}`);
  }
  return app.request(path, { ...init, headers });
}

function recordNotFoundError() {
  return new Prisma.PrismaClientKnownRequestError('Record not found', {
    code: 'P2025',
    clientVersion: 'test',
  });
}

describe('GET /api/tasks', () => {
  it('returns 200 with a list of tasks', async () => {
    const res = await request('/api/tasks');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual([serializedMockTask]);
    expect(taskStore.findMany).toHaveBeenCalledWith({
      where: { ownerId: 'user-1' },
      orderBy: { createdAt: 'desc' },
    });
    expect(canAccess).toHaveBeenCalledWith(
      'user-1',
      { type: 'task', ownerId: 'user-1' },
      'list',
    );
  });

  it('lists every task without per-task checks when the user can list and read any task', async () => {
    canAccess.mockResolvedValue(true);

    const res = await request('/api/tasks', {}, 'admin-1');

    expect(res.status).toBe(200);
    expect(taskStore.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
    });
    expect(canAccess).toHaveBeenCalledTimes(4);
  });

  it('returns an empty list without querying when the user cannot read tasks', async () => {
    canAccess.mockImplementation(
      async (_subject, _resource, action) => action === 'list',
    );

    const res = await request('/api/tasks');

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(taskStore.findMany).not.toHaveBeenCalled();
  });

  it('does not expose database fields missing from the response schema', async () => {
    taskStore.findMany.mockResolvedValueOnce([
      // Simulates a column added to the database model later.
      { ...mockTask, internalNote: 'secret' } as typeof mockTask,
    ]);

    const res = await request('/api/tasks');

    expect(await res.json()).toEqual([serializedMockTask]);
  });

  it('returns a generic 500 response without exposing exception details', async () => {
    const databaseError = new Error('Sensitive database details');
    taskStore.findMany.mockRejectedValueOnce(databaseError);
    const childLogger = spyOn(logger, 'child');

    const res = await request('/api/tasks');

    expect(res.status).toBe(500);
    const requestId = res.headers.get('X-Request-ID');
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    const responseBody = await res.text();
    expect(JSON.parse(responseBody)).toEqual({
      error: 'Internal Server Error',
    });
    expect(childLogger).toHaveBeenCalledWith({ requestId });
    expect(responseBody).not.toContain('Sensitive database details');
  });

  describe('Task authorization', () => {
    it('rejects requests without a bearer token', async () => {
      const res = await app.request('/api/tasks');

      expect(res.status).toBe(401);
    });

    it('rejects malformed bearer tokens', async () => {
      const res = await app.request('/api/tasks', {
        headers: { Authorization: 'Bearer not-a-jwt' },
      });

      expect(res.status).toBe(401);
    });

    it('rejects tokens issued for a different audience', async () => {
      const token = await tokenFor('user-1', 'other-api');
      const res = await app.request('/api/tasks', {
        headers: { Authorization: `Bearer ${token}` },
      });

      expect(res.status).toBe(401);
    });

    it('rejects users without an applicable Casbin policy', async () => {
      canAccess.mockResolvedValue(false);
      const res = await request('/api/tasks');

      expect(res.status).toBe(403);
    });

    it("does not return another user's task", async () => {
      taskStore.findUnique.mockResolvedValueOnce(null);

      const res = await request('/api/tasks/task-1', {}, 'user-2');

      expect(res.status).toBe(404);
      expect(taskStore.findUnique).toHaveBeenCalledWith({
        where: { id: 'task-1' },
      });
    });

    it("hides another user's task from detail, update, and delete", async () => {
      for (const init of [
        {},
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'Updated Task' }),
        },
        { method: 'DELETE' },
      ]) {
        const res = await request('/api/tasks/task-1', init, 'user-2');

        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'Task not found' });
      }
      expect(taskStore.update).not.toHaveBeenCalled();
      expect(taskStore.delete).not.toHaveBeenCalled();
    });
  });

  it('returns a UUID request ID and exposes it to browser clients', async () => {
    const childLogger = spyOn(logger, 'child');
    const res = await request('/api/tasks?secret=value', {
      headers: { Origin: 'http://localhost:5173' },
    });

    expect(res.status).toBe(200);
    const requestId = res.headers.get('X-Request-ID');
    expect(requestId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(res.headers.get('Access-Control-Expose-Headers')).toContain(
      'X-Request-ID',
    );
    expect(childLogger).toHaveBeenCalledWith({ requestId });
  });
});

describe('Not found routes', () => {
  it('returns a JSON 404 response', async () => {
    const res = await app.request('/api/missing');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not Found' });
  });

  it('does not expose the removed JSON OpenAPI endpoint', async () => {
    const res = await app.request('/api/openapi.json');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not Found' });
  });

  it('does not serve the OpenAPI YAML from the backend', async () => {
    const res = await app.request('/api/openapi.yaml');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not Found' });
  });

  it('does not serve Swagger UI from the backend', async () => {
    const res = await app.request('/api/docs');

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not Found' });
  });
});

describe('GET /api/tasks/:id', () => {
  it('returns 200 with the task when found', async () => {
    const res = await request('/api/tasks/task-1');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(serializedMockTask);
  });

  it('returns 404 when task is not found', async () => {
    taskStore.findUnique.mockResolvedValueOnce(null);
    const res = await request('/api/tasks/nonexistent');
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ error: 'Task not found' });
  });
});

describe('POST /api/tasks', () => {
  it('returns 201 with the created task', async () => {
    const res = await request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test Task', description: 'A test task' }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body).toEqual(serializedMockTask);
    expect(canAccess).toHaveBeenCalledWith(
      'user-1',
      { type: 'task', ownerId: 'user-1' },
      'create',
    );
    expect(taskStore.create).toHaveBeenCalledWith({
      data: {
        ownerId: 'user-1',
        title: 'Test Task',
        description: 'A test task',
      },
    });
  });

  it('returns 400 when title is missing', async () => {
    const res = await request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: 'No title' }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: 'Request validation failed',
      issues: [{ path: 'title', message: expect.any(String) }],
    });
    expect(taskStore.create).not.toHaveBeenCalled();
  });

  it('stores the title without surrounding whitespace', async () => {
    const res = await request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '  Test Task  ' }),
    });
    expect(res.status).toBe(201);
    expect(taskStore.create).toHaveBeenCalledWith({
      data: { ownerId: 'user-1', title: 'Test Task', description: null },
    });
  });

  it('returns 400 when the title contains only whitespace', async () => {
    const res = await request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '   ' }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: 'Request validation failed',
      issues: [{ path: 'title', message: 'Title is required' }],
    });
    expect(taskStore.create).not.toHaveBeenCalled();
  });

  it('returns 400 when the JSON body is malformed', async () => {
    const res = await request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{',
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String) });
  });
});

describe('PUT /api/tasks/:id', () => {
  it('returns 400 for an unknown status or an overlong or blank title', async () => {
    for (const body of [
      { status: 'ARCHIVED' },
      { title: 'x'.repeat(201) },
      { title: '   ' },
    ]) {
      const res = await request('/api/tasks/task-1', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(res.status).toBe(400);
      const [path] = Object.keys(body);
      expect(await res.json()).toEqual({
        error: 'Request validation failed',
        issues: [{ path, message: expect.any(String) }],
      });
    }
    expect(taskStore.update).not.toHaveBeenCalled();
  });

  it('returns 404 without updating when the task does not exist', async () => {
    taskStore.findUnique.mockResolvedValueOnce(null);
    const res = await request('/api/tasks/nonexistent', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Task' }),
    });
    expect(res.status).toBe(404);
    expect(taskStore.update).not.toHaveBeenCalled();
  });

  it('returns 200 with the updated task', async () => {
    const res = await request('/api/tasks/task-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Task' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(serializedMockTask);
    expect(canAccess).toHaveBeenCalledWith(
      'user-1',
      { type: 'task', ownerId: 'user-1' },
      'update',
    );
    expect(taskStore.update).toHaveBeenCalledWith({
      where: { id: 'task-1', ownerId: 'user-1' },
      data: { title: 'Updated Task' },
    });
  });

  it('returns 404 when task is not found', async () => {
    taskStore.update.mockRejectedValueOnce(recordNotFoundError());
    const res = await request('/api/tasks/nonexistent', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Task' }),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ error: 'Task not found' });
  });

  it('returns 500 for unexpected database errors', async () => {
    taskStore.update.mockRejectedValueOnce(new Error('Database unavailable'));

    const res = await request('/api/tasks/task-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Task' }),
    });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal Server Error' });
  });
});

describe('DELETE /api/tasks/:id', () => {
  it('returns 204 when task is deleted', async () => {
    const res = await request('/api/tasks/task-1', {
      method: 'DELETE',
    });
    expect(res.status).toBe(204);
    expect(canAccess).toHaveBeenCalledWith(
      'user-1',
      { type: 'task', ownerId: 'user-1' },
      'delete',
    );
    expect(taskStore.delete).toHaveBeenCalledWith({
      where: { id: 'task-1', ownerId: 'user-1' },
    });
  });

  it('returns 404 when task is not found', async () => {
    taskStore.delete.mockRejectedValueOnce(recordNotFoundError());
    const res = await request('/api/tasks/nonexistent', {
      method: 'DELETE',
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ error: 'Task not found' });
  });
});
