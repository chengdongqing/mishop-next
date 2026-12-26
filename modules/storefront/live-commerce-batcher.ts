/**
 * Read-only storefront display cache. Keys are individual product IDs (not arbitrary
 * request combinations); overlapping calls share pending reads. It never authorizes
 * an order or cart write. A process holds a fixed number of entries, including misses
 * and in-flight reads, and performs only one bounded SQL batch at a time.
 */
type Row = { id: number };
type Ready<T> = { kind: "ready"; value: T | null; expires: number };
type Pending<T> = {
  kind: "pending";
  promise: Promise<T | null>;
  resolve(value: T | null): void;
  reject(error: unknown): void;
};
type Entry<T> = Ready<T> | Pending<T>;
type Options = { maxEntries?: number; maxBatch?: number; ttlMs?: number; delayMs?: number };

export function createLiveCommerceBatcher<T extends Row>(
  load: (ids: number[]) => Promise<T[]>,
  { maxEntries = 4096, maxBatch = 1000, ttlMs = 1000, delayMs = 2 }: Options = {},
) {
  const entries = new Map<number, Entry<T>>();
  const queue: Array<[number, Pending<T>]> = [];
  let running = false;
  let scheduled = false;

  async function flush() {
    scheduled = false;
    if (running) return;
    running = true;
    try {
      while (queue.length) {
        const batch = queue.splice(0, maxBatch);
        // Bound display staleness by the start of the underlying read, not its
        // completion. A slow query must not extend the lifetime of its snapshot.
        const expires = Date.now() + ttlMs;
        try {
          const rows = new Map((await load(batch.map(([id]) => id))).map((row) => [row.id, row]));
          for (const [id, entry] of batch) {
            const value = rows.get(id) ?? null;
            entries.set(id, { kind: "ready", value, expires });
            entry.resolve(value);
          }
        } catch (error) {
          // Never cache a failed DB read, and never serve stale success as fallback.
          for (const [id, entry] of batch) {
            entries.delete(id);
            entry.reject(error);
          }
        }
      }
    } finally {
      running = false;
    }
  }

  async function read(input: number[]): Promise<T[]> {
    const ids = [...new Set(input)].sort((a, b) => a - b);
    if (!ids.length) return [];
    const now = Date.now();
    for (const id of ids) {
      const entry = entries.get(id);
      if (entry?.kind === "ready" && entry.expires <= now) entries.delete(id);
    }
    const missing = ids.filter((id) => !entries.has(id));
    const requested = new Set(ids);
    // Evict only completed entries, never a promised in-flight lookup. Capacity
    // is reserved before adding any promises, so a rejected request cannot leak.
    if (entries.size + missing.length > maxEntries) {
      for (const [id, entry] of entries) {
        if (entries.size + missing.length <= maxEntries) break;
        if (entry.kind === "ready" && !requested.has(id)) entries.delete(id);
      }
      if (entries.size + missing.length > maxEntries)
        throw new Error("Public commerce lookup is busy");
    }
    for (const id of missing) {
      let resolve!: Pending<T>["resolve"];
      let reject!: Pending<T>["reject"];
      const promise = new Promise<T | null>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      const entry: Pending<T> = { kind: "pending", promise, resolve, reject };
      entries.set(id, entry);
      queue.push([id, entry]);
    }
    if (queue.length && !scheduled && !running) {
      scheduled = true;
      setTimeout(() => void flush(), delayMs);
    }
    const values = await Promise.all(
      ids.map((id) => {
        const entry = entries.get(id)!;
        return entry.kind === "ready" ? Promise.resolve(entry.value) : entry.promise;
      }),
    );
    return values.filter((value) => value !== null) as T[];
  }

  return { read, size: () => entries.size };
}
