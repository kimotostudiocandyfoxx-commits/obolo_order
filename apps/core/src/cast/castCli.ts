import { readFileSync } from 'node:fs';
import { loadConfig } from '../config';
import { connect, guardEnvironment } from '../db/db';
import { R2MediaBackend } from '../media/r2';
import { RunwareFigureGenerator } from '../figure/runware';
import { sharpImageOps } from '../figure/imageOps';
import { RunwareHead3dModeller } from '../head3d/runware';
import { GltfTransformDeriver } from '../head3d/derive';
import { sharpOps } from '../head3d/imageOps';
import { effectiveJobCaps } from '../money/avatar';
import { moneyConfigOf } from '../money/context';
import { head3dOpen } from '../head3d/service';
import { RunwarePortraitMaker } from './portrait';
import { runCast } from './run';

/**
 * The OPERATOR job that seeds the demo cast (workflow "Seed demo cast" -> Cloud Run job obolo-core-cast, same image as the service). It is not a route: nothing on the
 * internet can start it. Input comes from environment variables the workflow sets (CAST_*); the owner's address is read from CAST_OWNER_EMAIL, hashed like a login, and
 * never printed. Output: one JSON line per member and a final summary (ids shortened, no address, no key). Exit code 0 only when every chosen member is done.
 */
async function main() {
  const env = process.env;
  const stage = (env.CAST_STAGE ?? 'dry') as 'dry' | 'pilot' | 'all';
  if (!['dry', 'pilot', 'all'].includes(stage)) throw new Error('CAST_STAGE must be dry, pilot or all');
  if (env.CORE_ENV !== 'real') throw new Error('the cast job runs against the real environment only (CORE_ENV=real)');
  const email = env.CAST_OWNER_EMAIL ?? '';
  const prefix = env.CAST_HERO_PREFIX ?? '';
  if (!email === !prefix) throw new Error('exactly one of CAST_OWNER_EMAIL / CAST_HERO_PREFIX is required');
  // the service configuration, validated the same way (the job never calls the old API: the value only satisfies the check)
  const cfg = loadConfig({ ...env, OLD_API_URL: env.OLD_API_URL ?? 'https://not-used.invalid' });
  if (email && !cfg.AUTH_PEPPER) throw new Error('AUTH_PEPPER is required (the owner account is found by its login hash)');
  const h = connect(cfg.DATABASE_URL, cfg.DB_POOL_MAX);
  try {
    await guardEnvironment(h, 'real');
    const loadSharp = async () => {
      const m = (await import('sharp')) as unknown as { default?: unknown };
      return (m.default ?? m) as never;
    };
    const sharp = await loadSharp();
    const backend = cfg.R2_ACCOUNT_ID ? new R2MediaBackend({ accountId: cfg.R2_ACCOUNT_ID, bucket: cfg.R2_BUCKET!, accessKeyId: cfg.R2_ACCESS_KEY_ID!, secretAccessKey: cfg.R2_SECRET_ACCESS_KEY!, ...(cfg.R2_ENDPOINT ? { endpoint: cfg.R2_ENDPOINT } : {}), loadSharp }) : null;
    if (!backend && stage !== 'dry') throw new Error('R2 settings are required to seed');
    const paid = stage !== 'dry';
    if (paid && !(cfg.FACE_PHOTO_ENABLED && cfg.LEGAL_GATE_L1_L12_PASSED && cfg.FACE_FIGURE_ENABLED && cfg.HEAD3D_ENABLED)) throw new Error('the face gates (figure + 3D head) are closed in this configuration: the cast uses exactly the same gates as a member');
    const money = moneyConfigOf(cfg);
    const caps = effectiveJobCaps(cfg, money);
    const figureGen = paid && cfg.FIGURE_GENERATOR === 'runware' ? new RunwareFigureGenerator({ apiKey: cfg.RUNWARE_API_KEY!, ops: sharpImageOps(sharp as Parameters<typeof sharpImageOps>[0]), robeRef: readFileSync(cfg.FIGURE_ROBE_REF_PATH!), yenPerUsd: 160, userCapYen: caps.figure }) : null;
    const ops = sharpOps(sharp);
    const modeller = paid && cfg.HEAD3D_GENERATOR === 'runware' ? new RunwareHead3dModeller({ apiKey: cfg.RUNWARE_API_KEY!, ops, yenPerUsd: 160, userCapYen: Math.min(caps.head, cfg.AVATAR_USER_CAP_YEN) }) : null;
    const deriver = paid && modeller ? await GltfTransformDeriver.create() : null;
    const log = (l: Record<string, unknown>) => console.log(JSON.stringify(l));
    const clock = () => new Date();
    const store = backend ?? ({ putObject: async () => { throw new Error('no storage'); }, remove: async () => undefined, probe: async () => null, presignPut: async () => '' } as never);
    // billing is off in the real environment (AVATAR_BILLING off): the seeding is absorbed by the operator and no mana moves
    const figure = { db: h.db, cfg, clock, backend: store, generator: figureGen, log };
    const head = { db: h.db, cfg, clock, backend: store, modeller, deriver, ops: modeller ? ops : null, log };
    if (paid && !head3dOpen(cfg, !!modeller && !!deriver)) throw new Error('the 3D head is not available in this configuration');
    const result = await runCast(
      { db: h.db, clock, cfg, backend: store, portrait: paid ? new RunwarePortraitMaker({ apiKey: cfg.RUNWARE_API_KEY! }) : null, figure, head, sharp: sharp as never, log, waitLiveMs: 10 * 60_000 },
      {
        stage, ...(email ? { ownerEmail: email } : { heroPrefix: prefix }), ...(cfg.AUTH_PEPPER ? { pepper: cfg.AUTH_PEPPER } : {}), maxYen: Number(env.CAST_MAX_YEN ?? '900'), par: Math.max(1, Math.min(2, Number(env.CAST_PAR ?? '2'))),
        only: (env.CAST_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean), reset: env.CAST_RESET === 'true', deleteOld: (env.CAST_DELETE_OLD ?? '').split(',').map((s) => s.trim()).filter(Boolean),
      },
    );
    log({ msg: 'cast summary', stage, ok: result.ok, problems: result.problems, hero: result.hero8, heroVia: result.heroVia, heroFacts: result.heroFacts, estimateYen: result.estimateYen, planned: result.planned, old: result.old, reset: result.reset, members: result.members, status: result.status });
    process.exitCode = result.ok ? 0 : 1;
  } finally {
    await h.close();
  }
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
