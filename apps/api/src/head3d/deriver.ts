import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** the tiers made from one master (spec §3): R / M / S GLBs (cards: a separate renderer, not built yet) */
export type Tiers = { r: Buffer; m: Buffer; s: Buffer; stats: Record<string, unknown> };

export interface TierDeriver {
  /** eyes: the eye measure of the clean front view (fractions of its height) → the neck line stored with the head */
  derive(master: Buffer, eyes?: { eyeY: number; eyeFrac: number } | null): Promise<Tiers>;
}

/**
 * The job image's deriver: scripts/head3d/derive.mjs (gltf-transform + meshoptimizer, measured in the e2e test) run as a
 * child process, so the API itself needs no 3D libraries. HEAD3D_TOOLS = the folder with those node modules (the Cloud
 * Run job image, spec §2 "Where it runs"); HEAD3D_SCRIPT = the script's path in the image.
 */
export class CommandTierDeriver implements TierDeriver {
  constructor(
    private readonly script: string,
    private readonly tools: string,
    private readonly run: (file: string, args: string[], env: NodeJS.ProcessEnv) => Promise<string> = (file, args, env) =>
      new Promise((ok, no) => execFile(file, args, { env, timeout: 180_000, maxBuffer: 4 << 20 }, (e, out) => (e ? no(e) : ok(String(out))))),
  ) {}

  async derive(master: Buffer, eyes?: { eyeY: number; eyeFrac: number } | null): Promise<Tiers> {
    const dir = await mkdtemp(join(tmpdir(), 'head3d-'));
    try {
      await writeFile(join(dir, 'master.glb'), master);
      const out = await this.run(process.execPath, [this.script, join(dir, 'master.glb'), dir, ...(eyes ? ['--eyes', `${eyes.eyeY},${eyes.eyeFrac}`] : [])], { ...process.env, M3D_TOOLS: this.tools });
      const line = out.trim().split('\n').pop() ?? '{}';
      const stats = JSON.parse(line) as Record<string, unknown>;
      const [r, m, s] = await Promise.all(['r', 'm', 's'].map((t) => readFile(join(dir, `${t}.glb`))));
      return { r, m, s, stats };
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}
