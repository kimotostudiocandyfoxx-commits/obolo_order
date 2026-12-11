import { randomUUID } from 'node:crypto';

/**
 * 半月編 中級ムービー魔法 (client 2026-12-11, M-D001): ONE still turned into a few seconds of real motion on Runware's
 * cheap image-to-video (Seedance 1 class, HALF_MOTION_MODEL). The only place in the user path that calls a
 * video-generation model — R13's rule (docs/動画の作り方.md §6, mv/cut.test.ts) allows exactly this file, by the client's
 * decision: the ordinary ムービー魔法 stays pictures that move (ffmpeg only).
 */
export const HALF_MOTION_SECONDS = 5;
export type HalfMotionDeps = { fetch?: typeof fetch; sleep?: (ms: number) => Promise<void>; now?: () => number };
export type HalfMotion = { bytes: Buffer; costUsd: number | null; model: string; ms: number };

const API = 'https://api.runware.ai/v1';

export async function halfMotion(key: string, model: string, still: Buffer, prompt: string, deps: HalfMotionDeps = {}): Promise<HalfMotion> {
  const f = deps.fetch ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const call = async (tasks: unknown[]) => {
    const r = await f(API, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` }, body: JSON.stringify(tasks), signal: AbortSignal.timeout(60_000) });
    const j = (await r.json().catch(() => ({}))) as { data?: Record<string, unknown>[]; errors?: unknown[] };
    if (!r.ok || j.errors?.length) throw new Error(`motion ${r.status} ${JSON.stringify(j.errors ?? '').slice(0, 300)}`);
    return j.data ?? [];
  };
  const taskUUID = randomUUID();
  const t0 = now();
  await call([
    {
      taskType: 'videoInference',
      taskUUID,
      model,
      positivePrompt: prompt.slice(0, 900),
      duration: HALF_MOTION_SECONDS,
      width: 864,
      height: 480,
      frameImages: [{ inputImage: `data:image/jpeg;base64,${still.toString('base64')}`, frame: 'first' }],
      outputFormat: 'MP4',
      includeCost: true,
      deliveryMethod: 'async',
    },
  ]);
  for (;;) {
    await sleep(5_000);
    const d = (await call([{ taskType: 'getResponse', taskUUID }])).find((x) => x.taskUUID === taskUUID) as { status?: string; videoURL?: string; cost?: number } | undefined;
    if (d?.status === 'error') throw new Error('motion failed');
    if (d?.videoURL) {
      const r = await f(d.videoURL, { signal: AbortSignal.timeout(60_000) });
      if (!r.ok) throw new Error(`motion download ${r.status}`);
      return { bytes: Buffer.from(await r.arrayBuffer()), costUsd: typeof d.cost === 'number' ? d.cost : null, model, ms: now() - t0 };
    }
    if (now() - t0 > 300_000) throw new Error('motion timeout');
  }
}
