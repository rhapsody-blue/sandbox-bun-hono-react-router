import { describe, expect, it } from 'bun:test';
import {
  ApiError,
  assertValid,
  getFieldError,
  isRetryableError,
  RequestValidationError,
} from './errors';

describe('isRetryableError', () => {
  it('retries network errors and server errors only', () => {
    expect(isRetryableError(new TypeError('Failed to fetch'))).toBe(true);
    expect(isRetryableError(new ApiError('Server error', 500))).toBe(true);
    expect(isRetryableError(new ApiError('Not found', 404))).toBe(false);
    expect(isRetryableError(new Error('Unexpected error'))).toBe(false);
  });
});

describe('assertValid', () => {
  it('returns valid data and throws the issues of invalid data', () => {
    expect(assertValid({ success: true, data: { title: 'Task' } })).toEqual({
      title: 'Task',
    });

    const issues = [{ path: 'title', message: 'Title is required' }];
    const error = (() => {
      try {
        assertValid({ success: false, issues });
      } catch (caught) {
        return caught;
      }
    })();
    expect(error).toBeInstanceOf(RequestValidationError);
    expect(isRetryableError(error)).toBe(false);
    expect(getFieldError(error, 'title')).toBe('Title is required');
  });
});

describe('getFieldError', () => {
  it('reads issues from API errors and ignores other errors', () => {
    const error = new ApiError('Request validation failed', 400, [
      { path: 'description', message: 'Invalid description' },
    ]);
    expect(getFieldError(error, 'description')).toBe('Invalid description');
    expect(getFieldError(error, 'title')).toBeUndefined();
    expect(getFieldError(new Error('Unexpected'), 'title')).toBeUndefined();
  });
});
