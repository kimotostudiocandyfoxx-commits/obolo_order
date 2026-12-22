import { FigureError, type FigureFiles, type FigureGenerator, type FigureRequest, type FigureResult } from './types';

/** a valid 1x1 transparent webp (used when no figure files are given: unit tests do not need a real picture) */
const TINY = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');

/**
 * FAKE generator for tests and dev:local: no network, no key. Returns a fixed synthetic figure after `delayMs`; `fail` makes it throw
 * (always, or the first N calls). It records how many calls it got and the SIZE of each photo only (never the bytes).
 */
export class FakeFigureGenerator implements FigureGenerator {
  readonly name = 'fake';
  calls = 0;
  readonly photoSizes: number[] = [];
  constructor(
    private readonly o: { delayMs?: number; figure?: FigureFiles; fail?: boolean | number; failCode?: 'upstream' | 'quality' | 'timeout'; yen?: number } = {},
  ) {}
  async generate(req: FigureRequest, opts: { signal?: AbortSignal } = {}): Promise<FigureResult> {
    this.calls++;
    this.photoSizes.push(req.photo.length);
    const t0 = Date.now();
    if (this.o.delayMs) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, this.o.delayMs);
        opts.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new FigureError('timeout', 'aborted')); }, { once: true });
      });
    }
    const f = this.o.fail;
    if (f === true || (typeof f === 'number' && this.calls <= f)) throw new FigureError(this.o.failCode ?? 'upstream', 'fake failure');
    const fig = this.o.figure ?? { full: TINY, thumb: TINY };
    return { ...fig, yen: this.o.yen ?? 0, seconds: (Date.now() - t0) / 1000, route: 'fake', attempts: 1 };
  }
}
