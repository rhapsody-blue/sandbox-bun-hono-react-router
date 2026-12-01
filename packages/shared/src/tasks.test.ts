import { describe, expect, it } from 'bun:test';
import { TASK_TITLE_MAX_LENGTH } from './task-constants';
import { CreateTaskBody, TaskResponse, UpdateTaskBody } from './tasks';
import { validate } from './validation';

describe('CreateTaskBody', () => {
  it('trims the title', () => {
    expect(validate(CreateTaskBody, { title: '  Write notes  ' })).toEqual({
      success: true,
      data: { title: 'Write notes' },
    });
  });

  it('rejects a missing title or one containing only whitespace', () => {
    for (const body of [{}, { title: '' }, { title: '   ' }]) {
      const result = validate(CreateTaskBody, body as CreateTaskBody);
      expect(result).toEqual({
        success: false,
        issues: [{ path: 'title', message: expect.any(String) }],
      });
    }
    expect(validate(CreateTaskBody, { title: '   ' })).toEqual({
      success: false,
      issues: [{ path: 'title', message: 'Title is required' }],
    });
  });

  it('checks the maximum length after trimming', () => {
    const title = 'x'.repeat(TASK_TITLE_MAX_LENGTH);
    expect(validate(CreateTaskBody, { title: ` ${title} ` }).success).toBe(
      true,
    );
    expect(validate(CreateTaskBody, { title: `${title}x` })).toEqual({
      success: false,
      issues: [
        { path: 'title', message: 'Title must be 200 characters or fewer' },
      ],
    });
  });
});

describe('UpdateTaskBody', () => {
  it('accepts a partial update with a null description', () => {
    expect(
      validate(UpdateTaskBody, { description: null, status: 'DONE' }),
    ).toEqual({
      success: true,
      data: { description: null, status: 'DONE' },
    });
  });

  it('rejects an unknown status and a blank title', () => {
    const result = validate(UpdateTaskBody, {
      title: ' ',
      status: 'ARCHIVED' as never,
    });
    expect(result.success).toBe(false);
    expect(!result.success && result.issues.map(({ path }) => path)).toEqual([
      'title',
      'status',
    ]);
  });
});

describe('TaskResponse', () => {
  it('drops fields that are not part of the response', () => {
    const task = {
      id: 'task-1',
      title: 'Task',
      description: null,
      status: 'TODO',
      priority: 'MEDIUM',
      dueDate: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    } as const;
    expect(TaskResponse.parse({ ...task, ownerId: 'user-1' })).toEqual(task);
  });
});
