import { Head3dError, type DerivedTiers, type Head3dDeriver, type Head3dModelRequest, type Head3dModelResult, type Head3dModeller } from './types';

const TINY_WEBP = Buffer.from('UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==', 'base64');
/** the 12-byte header of an (empty) binary glTF: enough for a test or the lab to tell "a head file" from nothing */
const glb = (tag: string) => Buffer.concat([Buffer.from('glTF'), Buffer.from([2, 0, 0, 0, 12, 0, 0, 0]), Buffer.from(tag)]);

/**
 * FAKE modeller for tests and dev:local: no network, no key. After `delayMs` it returns a fixed raw head; `fail` makes it throw (always, or the first N
 * calls). It records how many calls it got and the SIZE of each figure only.
 */
export class FakeHead3dModeller implements Head3dModeller {
  readonly name = 'fake';
  calls = 0;
  readonly figureSizes: number[] = [];
  constructor(private readonly o: { delayMs?: number; fail?: boolean | number; failCode?: 'upstream' | 'quality' | 'timeout'; yen?: number; fit?: { s: number; dy: number; dx: number; yaw: number; roll: number } | null } = {}) {}
  async model(req: Head3dModelRequest, opts: { signal?: AbortSignal } = {}): Promise<Head3dModelResult> {
    this.calls++;
    this.figureSizes.push(req.figure.length);
    const t0 = Date.now();
    if (this.o.delayMs) {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, this.o.delayMs);
        opts.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Head3dError('timeout', 'aborted')); }, { once: true });
      });
    }
    const f = this.o.fail;
    if (f === true || (typeof f === 'number' && this.calls <= f)) {
      const e = new Head3dError(this.o.failCode ?? 'upstream', 'fake failure');
      e.spentYen = this.o.yen ?? 0;
      throw e;
    }
    return {
      rawGlb: glb('raw'),
      frontView: TINY_WEBP,
      fit: this.o.fit === undefined ? { s: 1.1, dy: -0.03, dx: 0, yaw: 0, roll: 0 } : this.o.fit ?? undefined,
      colours: { skin: '#c68a62', hair: '#2a1d16' },
      yen: this.o.yen ?? 0,
      seconds: (Date.now() - t0) / 1000,
      route: 'fake',
      attempts: 1,
    };
  }
}

/** FAKE deriver: three distinguishable placeholder files per tier (or the given ones), chin 0.11 */
export class FakeHead3dDeriver implements Head3dDeriver {
  readonly name = 'fake';
  calls = 0;
  constructor(private readonly o: { tiers?: Pick<DerivedTiers, 'r' | 'm' | 's'>; fail?: boolean } = {}) {}
  async derive(): Promise<DerivedTiers> {
    this.calls++;
    if (this.o.fail) throw new Head3dError('internal', 'fake derive failure', false);
    const t = this.o.tiers ?? { r: glb('r'), m: glb('m'), s: glb('s') };
    return { ...t, chin: 0.11, tris: { r: 14000, m: 3500, s: 720 } };
  }
}
