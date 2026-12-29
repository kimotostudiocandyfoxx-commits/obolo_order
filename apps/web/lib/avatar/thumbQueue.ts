// Bake queue of avatarThumb: jobs run ONE AT A TIME (one shared WebGL context), with a yield to the browser between jobs so scrolling stays smooth; the same key asked twice shares one job. Pure (injectable yield), tested in thumbQueue.test.ts.
export class BakeQueue<T> {
  private tail: Promise<unknown> = Promise.resolve(); private inflight = new Map<string, Promise<T>>();
  maxRunning = 0; private running = 0; started = 0;
  constructor(private yieldFn: () => Promise<void> = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)))) {}
  get pending() { return this.inflight.size; }
  run(key: string, job: () => Promise<T>): Promise<T> {
    const have = this.inflight.get(key); if (have) return have;
    const p = this.tail.then(() => this.yieldFn()).then(async () => { this.running++; this.started++; this.maxRunning = Math.max(this.maxRunning, this.running); try { return await job(); } finally { this.running--; } });
    this.tail = p.catch(() => {}); const q = p.finally(() => this.inflight.delete(key)); this.inflight.set(key, q); return q;
  }
}
