import { randomUUID } from 'node:crypto';

/** what one Tripo call made */
export type TripoResult = { glb: Buffer; usd: number; ms: number };

export interface TripoMaker {
  /** 4 clean views (front, left, back, right) -> one textured GLB */
  make(views: [Buffer, Buffer, Buffer, Buffer], faceLimit: number): Promise<TripoResult>;
}

/** Tripo 3.1 multi-view through Runware (the lab's runner: scripts/planet-mini/run.mjs, scripts/head3d/e2e.mjs) */
export const TRIPO_MODEL = 'tripo:v3.1@0';
/** the rich master: 20k faces at the same price as 12k (spec §3) */
export const TRIPO_FACE_LIMIT = 20000;

type Fetch = typeof fetch;

/**
 * Runware 3dInference, async delivery, polled. Never logs the key or the pictures. `fetchFn` / `sleep` are injected so
 * the tests run with mocks (no paid call in a test).
 */
export class RunwareTripo implements TripoMaker {
  constructor(
    private readonly key: string,
    private readonly fetchFn: Fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
    private readonly pollMs = 5000,
    private readonly maxPolls = 160,
  ) {}

  private async api(body: unknown, ms: number): Promise<{ data?: Record<string, unknown>[]; errors?: unknown[] }> {
    const res = await this.fetchFn('https://api.runware.ai/v1', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(ms),
    });
    const j = (await res.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; errors?: unknown[] };
    const got = (j.data ?? []).some((d) => d.outputs);
    if (j.errors?.length && !got) throw new Error(`tripo ${res.status} ${JSON.stringify(j.errors).slice(0, 300)}`);
    return j;
  }

  async make(views: [Buffer, Buffer, Buffer, Buffer], faceLimit = TRIPO_FACE_LIMIT): Promise<TripoResult> {
    const t0 = Date.now();
    const taskUUID = randomUUID();
    const images = views.map((v) => `data:image/jpeg;base64,${v.toString('base64')}`);
    type Out = { taskUUID?: string; status?: string; cost?: number; outputs?: { files?: { url: string; role?: string }[] } };
    const first = await this.api([{ taskType: '3dInference', taskUUID, model: TRIPO_MODEL, inputs: { images }, settings: { pbr: false, textureAlignment: 'original_image', faceLimit }, outputType: 'URL', outputFormat: 'GLB', deliveryMethod: 'async', includeCost: true }], 120_000);
    let d = (first.data as Out[] | undefined)?.find((x) => x.taskUUID === taskUUID && x.outputs?.files?.length);
    for (let k = 0; !d && k < this.maxPolls; k++) {
      await this.sleep(this.pollMs);
      const j = await this.api([{ taskType: 'getResponse', taskUUID }], 60_000);
      const r = (j.data as Out[] | undefined)?.find((x) => x.taskUUID === taskUUID);
      if (r?.status === 'error') throw new Error(`tripo error ${JSON.stringify(r).slice(0, 200)}`);
      if (r?.outputs?.files?.length) d = r;
    }
    if (!d) throw new Error('tripo: not back in time');
    const file = d.outputs!.files!.find((f) => !f.role) ?? d.outputs!.files![0];
    const res = await this.fetchFn(file.url, { signal: AbortSignal.timeout(120_000) });
    if (!res.ok) throw new Error(`tripo download ${res.status}`);
    return { glb: Buffer.from(await res.arrayBuffer()), usd: d.cost ?? 0, ms: Date.now() - t0 };
  }
}
