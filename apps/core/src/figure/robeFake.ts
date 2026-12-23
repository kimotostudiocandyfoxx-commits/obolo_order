import type { RobeRepainter } from './robeService';
/** FAKE repainter for tests / dev: no network. Returns the picture it was given (a repaint that changed nothing) after `delayMs`; `fail` makes it throw. */
export class FakeRobeRepainter implements RobeRepainter {
  readonly name = 'fake';
  calls = 0;
  constructor(private readonly o: { delayMs?: number; fail?: boolean; yen?: number; image?: Buffer } = {}) {}
  async repaint(figure: Buffer): Promise<{ image: Buffer; yen: number; seconds: number }> {
    this.calls++;
    if (this.o.delayMs) await new Promise((r) => setTimeout(r, this.o.delayMs));
    if (this.o.fail) throw new Error('fake repaint failure');
    return { image: this.o.image ?? figure, yen: this.o.yen ?? 3.5, seconds: (this.o.delayMs ?? 0) / 1000 };
  }
}
