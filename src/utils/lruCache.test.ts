import { describe, expect, it, vi } from 'vitest';
import { LruCache } from './lruCache';

describe('LruCache', () => {
  it('evicts the least recently used entry', () => {
    const onEvict = vi.fn();
    const cache = new LruCache<string, number>(2, onEvict);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.get('a');
    cache.set('c', 3);
    expect(cache.peek('b')).toBeUndefined();
    expect(cache.peek('a')).toBe(1);
    expect(onEvict).toHaveBeenCalledWith('b', 2);
  });

  it('runs the eviction callback for every entry on clear', () => {
    const onEvict = vi.fn();
    const cache = new LruCache<string, number>(5, onEvict);
    cache.set('a', 1);
    cache.set('b', 2);
    cache.clear();
    expect(onEvict).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(0);
  });
});
