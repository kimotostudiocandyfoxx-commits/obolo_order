import { randomUUID } from 'node:crypto';
import { portraitPrompt, type CastMember } from './roster';

/**
 * Makes the synthetic "photo" of a cast member: ONE picture of a person who does not exist. The bytes go to the SAME figure job a member's photo goes to (startFigureJob: sniff,
 * size limit, sharp decode, generator) and are never stored: the figure job zero-fills the buffer when it is done. Nothing here writes a file or logs a picture or a URL.
 */
export interface PortraitMaker {
  readonly name: string;
  /** `yen` = what the provider says it cost */
  make(m: CastMember, o?: { signal?: AbortSignal }): Promise<{ photo: Buffer; yen: number }>;
}

export class PortraitError extends Error {
  /** yen already paid before the failure */
  spentYen = 0;
  constructor(readonly code: 'upstream' | 'timeout', message: string) {
    super(message);
    this.name = 'PortraitError';
  }
}

const BASE = 'https://api.runware.ai/v1';

/** the lab's fixture photo model (people.json photoModel); about 5 yen a picture */
export class RunwarePortraitMaker implements PortraitMaker {
  readonly name = 'runware-portrait';
  constructor(private readonly o: { apiKey: string; model?: string; yenPerUsd?: number; baseUrl?: string; fetch?: typeof fetch; timeoutMs?: number }) {
    if (!o.apiKey) throw new Error('RUNWARE_API_KEY is not set');
  }
  private async api(body: unknown, ms: number, signal?: AbortSignal): Promise<{ data?: Array<Record<string, unknown>>; errors?: Array<{ code?: string }> }> {
    const f = this.o.fetch ?? fetch;
    const res = await f(this.o.baseUrl ?? BASE, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.o.apiKey}` },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: Array<Record<string, unknown>>; errors?: Array<{ code?: string }> };
    const got = (j.data ?? []).some((d) => d.imageURL);
    // the provider's error code only (its message may echo the prompt)
    if (j.errors?.length && !got) throw new PortraitError('upstream', `provider error ${String(j.errors[0]?.code ?? res.status)}`);
    if (!res.ok && !got) throw new PortraitError('upstream', `provider status ${res.status}`);
    return j;
  }
  async make(m: CastMember, o: { signal?: AbortSignal } = {}): Promise<{ photo: Buffer; yen: number }> {
    const taskUUID = randomUUID();
    const f = this.o.fetch ?? fetch;
    const j = await this.api([{ taskType: 'imageInference', taskUUID, model: this.o.model ?? 'runware:400@6', positivePrompt: portraitPrompt(m).slice(0, 3000), width: 1024, height: 1024, numberResults: 1, outputType: 'URL', outputFormat: 'JPG', includeCost: true }], this.o.timeoutMs ?? 120_000, o.signal);
    let d = (j.data ?? []).find((r) => r.taskUUID === taskUUID && r.imageURL);
    for (let k = 0; !d && k < 40; k++) {
      await new Promise((r) => setTimeout(r, 2500));
      const p = await this.api([{ taskType: 'getResponse', taskUUID }], 60_000, o.signal);
      const x = (p.data ?? []).find((r) => r.taskUUID === taskUUID);
      if (x?.status === 'error') throw new PortraitError('upstream', 'provider task failed');
      if (x?.imageURL) d = x;
    }
    if (!d) throw new PortraitError('timeout', 'the provider took too long');
    const yen = Number(d.cost ?? 0) * (this.o.yenPerUsd ?? 160);
    const res = await f(String(d.imageURL), { signal: o.signal ? AbortSignal.any([o.signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000) });
    if (!res.ok) {
      const e = new PortraitError('upstream', `download status ${res.status}`);
      e.spentYen = yen;
      throw e;
    }
    return { photo: Buffer.from(await res.arrayBuffer()), yen };
  }
}

/** local / test only: a plain procedural JPEG (a real image file so the sniff and the decode paths run), 0 yen */
export class FakePortraitMaker implements PortraitMaker {
  readonly name = 'fake-portrait';
  calls = 0;
  constructor(private readonly sharp: (i: unknown) => { jpeg(o?: unknown): { toBuffer(): Promise<Buffer> } }, private readonly yen = 0) {}
  async make(m: CastMember): Promise<{ photo: Buffer; yen: number }> {
    this.calls++;
    const hue = [...m.slug].reduce((a, c) => a + c.charCodeAt(0), 0) % 255;
    const photo = await this.sharp({ create: { width: 96, height: 128, channels: 3, background: { r: 120 + (hue % 100), g: 150, b: 200 - (hue % 80) } } }).jpeg({ quality: 80 }).toBuffer();
    return { photo, yen: this.yen };
  }
}
