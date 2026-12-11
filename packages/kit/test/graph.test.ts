import { describe, expect, it, vi } from 'vitest';
import { CouldNotRead } from '../src/couldnotread';
import { graphOrFallback } from '../src/graph';

describe('graphOrFallback', () => {
  it('returns graph data without invoking fallback when non-empty', async () => {
    const cnr = new CouldNotRead();
    const fallback = vi.fn(async () => ['fb']);

    const res = await graphOrFallback(async () => ['a', 'b'], fallback, cnr, 'goals');

    expect(res).toEqual({ data: ['a', 'b'], from: 'graph' });
    expect(fallback).not.toHaveBeenCalled();
    expect(cnr.line()).toBeNull();
  });

  it('falls back and records reason when graph returns null or undefined', async () => {
    const cnr = new CouldNotRead();

    const r1 = await graphOrFallback(
      async () => null,
      async () => ({ count: 1 }),
      cnr,
      'goals',
    );
    expect(r1).toEqual({ data: { count: 1 }, from: 'fallback' });

    const r2 = await graphOrFallback(
      async () => undefined,
      async () => ({ count: 2 }),
      cnr,
      'projects',
    );
    expect(r2).toEqual({ data: { count: 2 }, from: 'fallback' });
    expect(cnr.list()).toHaveLength(2);
    expect(cnr.line()).toContain('goals');
    expect(cnr.line()).toContain('projects');
  });

  it('treats an empty array from graph as could not read and falls back', async () => {
    const cnr = new CouldNotRead();

    const res = await graphOrFallback<string[]>(
      async () => [],
      async () => ['fallback-item'],
      cnr,
      'reviews',
    );

    expect(res).toEqual({ data: ['fallback-item'], from: 'fallback' });
    expect(cnr.list()).toHaveLength(1);
    expect(cnr.list()[0].source).toBe('reviews');
  });

  it('catches graph errors, records them, and falls back', async () => {
    const cnr = new CouldNotRead();

    const res = await graphOrFallback(
      async () => {
        throw new Error('scope off');
      },
      async () => 'fallback-value',
      cnr,
      'goals',
    );

    expect(res).toEqual({ data: 'fallback-value', from: 'fallback' });
    expect(cnr.line()).toBe('Could not read: goals (scope off).');
  });
});
