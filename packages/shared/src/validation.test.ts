import { describe, expect, it } from 'bun:test';
import { toValidationIssues } from './validation';

describe('toValidationIssues', () => {
  it('joins path segments with dots and keeps an empty path for the root', () => {
    expect(
      toValidationIssues([
        { path: ['items', 0, { key: 'title' }], message: 'Invalid title' },
        { message: 'Invalid body' },
      ]),
    ).toEqual([
      { path: 'items.0.title', message: 'Invalid title' },
      { path: '', message: 'Invalid body' },
    ]);
  });
});
