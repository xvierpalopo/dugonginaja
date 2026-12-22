interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Small in-memory cache for a warm server instance. Entries expire, the least recently used one goes
 * first when it is full, and callers asking for the same key at the same time share one lookup.
 */
export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private readonly pending = new Map<string, Promise<T>>();

  constructor(
    private readonly maxEntries: number,
    private readonly now: () => number = Date.now
  ) {}

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    if (entry.expiresAt <= this.now()) return undefined;
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number): void {
    this.entries.delete(key);
    if (ttlMs <= 0) return;
    this.entries.set(key, { value, expiresAt: this.now() + ttlMs });
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
  }

  /** `ttlOf` decides per value how long to keep it; 0 means do not keep it. */
  async remember(key: string, load: () => Promise<T>, ttlOf: (value: T) => number): Promise<T> {
    const cached = this.get(key);
    if (cached !== undefined) return cached;
    const running = this.pending.get(key);
    if (running) return running;

    const task = load()
      .then((value) => {
        this.set(key, value, ttlOf(value));
        return value;
      })
      .finally(() => this.pending.delete(key));
    this.pending.set(key, task);
    return task;
  }

  get size(): number {
    return this.entries.size;
  }
}
