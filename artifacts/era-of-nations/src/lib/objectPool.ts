/**
 * Optimization 2: Generic Object Pool
 *
 * Eliminates GC pressure from frequent Instantiate/Destroy cycles.
 * Objects are deactivated (reset + returned to pool) instead of destroyed.
 * Avoids per-frame allocations for short-lived game objects (army tokens,
 * floating text notifications, UI indicators).
 *
 * Usage:
 *   const pool = new ObjectPool(() => createObj(), (obj) => resetObj(obj), 20);
 *   const item = pool.acquire();    // get one (from pool or freshly created)
 *   pool.release(item);             // return it (reset, no GC)
 *   pool.releaseAll();              // return every active item at once
 */

export class ObjectPool<T> {
  private readonly pool: T[] = [];
  private readonly active = new Set<T>();
  private readonly factory: () => T;
  private readonly reset: (obj: T) => void;

  /**
   * @param factory      Creates a new object when the pool is empty.
   * @param reset        Resets/clears an object before returning it to the pool.
   * @param initialSize  Pre-warms the pool with this many objects.
   */
  constructor(factory: () => T, reset: (obj: T) => void, initialSize = 8) {
    this.factory = factory;
    this.reset   = reset;
    // Pre-warm: create objects upfront so first-frame usage never allocates.
    for (let i = 0; i < initialSize; i++) {
      this.pool.push(factory());
    }
  }

  /** Get an object from the pool (or create one if empty). */
  acquire(): T {
    const obj = this.pool.pop() ?? this.factory();
    this.active.add(obj);
    return obj;
  }

  /** Return an object to the pool. It is reset before being stored. */
  release(obj: T): void {
    if (!this.active.has(obj)) return; // already released or not ours
    this.active.delete(obj);
    this.reset(obj);
    this.pool.push(obj);
  }

  /** Return all currently active objects to the pool at once. */
  releaseAll(): void {
    for (const obj of this.active) {
      this.reset(obj);
      this.pool.push(obj);
    }
    this.active.clear();
  }

  /** Number of objects currently in use. */
  get activeCount(): number { return this.active.size; }

  /** Number of objects sitting idle in the pool. */
  get poolSize(): number { return this.pool.length; }

  /** Total objects managed (active + idle). */
  get totalSize(): number { return this.active.size + this.pool.length; }

  /** Iterate over all currently active objects (read-only). */
  forEachActive(fn: (obj: T) => void): void {
    for (const obj of this.active) fn(obj);
  }
}

// ── React-friendly hook for a stable pool reference ───────────────────────────
// Keeps the pool alive across re-renders and cleans up on unmount.
import { useEffect, useRef } from "react";

export function useObjectPool<T>(
  factory: () => T,
  reset: (obj: T) => void,
  initialSize = 8,
): ObjectPool<T> {
  const poolRef = useRef<ObjectPool<T> | null>(null);
  if (!poolRef.current) {
    poolRef.current = new ObjectPool(factory, reset, initialSize);
  }
  useEffect(() => {
    // Release all on unmount to avoid dangling references.
    return () => poolRef.current?.releaseAll();
  }, []);
  return poolRef.current;
}
