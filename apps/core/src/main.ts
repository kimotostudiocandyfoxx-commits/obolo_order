import { loadConfig } from './config';
import { moneyConfigOf } from './money/context';
import { effectiveJobCaps } from './money/avatar';
import { buildApp } from './app';
import { connect, guardEnvironment, migrate } from './db/db';
import { R2MediaBackend } from './media/r2';
import { readFileSync } from 'node:fs';
import { RunwareFigureGenerator } from './figure/runware';
import { sharpImageOps } from './figure/imageOps';
import { RunwareRobeRepainter, sharpRobeOps } from './figure/robeRunware';
import type { RobeOps } from './figure/robeService';
import type { FigureGenerator } from './figure/types';
import { RunwareHead3dModeller } from './head3d/runware';
import { GltfTransformDeriver } from './head3d/derive';
import { sharpOps } from './head3d/imageOps';
import type { Head3dDeriver, Head3dImageOps, Head3dModeller } from './head3d/types';

async function main() {
  const cfg = loadConfig();
  const h = connect(cfg.DATABASE_URL, cfg.DB_POOL_MAX);
  // Cloud Run starts several instances; the migration runner is idempotent, but real environments migrate by hand (db:migrate)
  if (cfg.CORE_ENV === 'test') await migrate(h.sql);
  await guardEnvironment(h, cfg.CORE_ENV);
  // the core's own media bucket (R2). Without the R2_* settings there is no storage: uploads answer 503 (UnconfiguredBackend inside buildApp)
  const loadSharp = async () => {
    const m = (await import('sharp')) as unknown as { default?: unknown };
    return (m.default ?? m) as never;
  };
  const mediaBackend = cfg.R2_ACCOUNT_ID
    ? new R2MediaBackend({ accountId: cfg.R2_ACCOUNT_ID, bucket: cfg.R2_BUCKET!, accessKeyId: cfg.R2_ACCESS_KEY_ID!, secretAccessKey: cfg.R2_SECRET_ACCESS_KEY!, ...(cfg.R2_ENDPOINT ? { endpoint: cfg.R2_ENDPOINT } : {}), loadSharp })
    : undefined;
  // the real figure generator exists only when asked for (FACE_FIGURE_ENABLED + FIGURE_GENERATOR=runware); the fake one is built by buildApp (test environment only)
  let figureGenerator: FigureGenerator | undefined;
  if (cfg.FACE_FIGURE_ENABLED && cfg.FIGURE_GENERATOR === 'runware') {
    const sharp = await loadSharp();
    figureGenerator = new RunwareFigureGenerator({ apiKey: cfg.RUNWARE_API_KEY!, ops: sharpImageOps(sharp as Parameters<typeof sharpImageOps>[0]), robeRef: readFileSync(cfg.FIGURE_ROBE_REF_PATH!), yenPerUsd: 160, userCapYen: effectiveJobCaps(cfg, moneyConfigOf(cfg)).figure });
  }
  // the real 3D-head adapters exist only when asked for (HEAD3D_ENABLED + HEAD3D_GENERATOR=runware); a missing derive library stops the start (never a half-working job)
  let head3dModeller: Head3dModeller | undefined, head3dDeriver: Head3dDeriver | undefined, head3dOps: Head3dImageOps | undefined;
  if (cfg.HEAD3D_ENABLED && cfg.HEAD3D_GENERATOR === 'runware') {
    const ops = sharpOps((await loadSharp()) as never);
    head3dModeller = new RunwareHead3dModeller({ apiKey: cfg.RUNWARE_API_KEY!, ops, yenPerUsd: 160, userCapYen: Math.min(effectiveJobCaps(cfg, moneyConfigOf(cfg)).head, cfg.AVATAR_USER_CAP_YEN) });
    head3dDeriver = await GltfTransformDeriver.create();
    head3dOps = ops;
  }
  // the robe repaint (ROBE_REPAINT_ENABLED): the same model + key as the figure, the compositing is local
  let robeRepainter: RunwareRobeRepainter | undefined, robeOps: RobeOps | undefined;
  if (cfg.ROBE_REPAINT_ENABLED && cfg.FIGURE_GENERATOR === 'runware') {
    const sharp = await loadSharp();
    robeRepainter = new RunwareRobeRepainter({ apiKey: cfg.RUNWARE_API_KEY!, ops: sharpImageOps(sharp as Parameters<typeof sharpImageOps>[0]), yenPerUsd: 160 });
    robeOps = sharpRobeOps(sharp as never);
  }
  const app = buildApp({ cfg, db: h.db, ping: h.ping, ...(mediaBackend ? { mediaBackend } : {}), ...(figureGenerator ? { figureGenerator } : {}), ...(head3dModeller ? { head3dModeller, head3dDeriver, head3dOps } : {}), ...(robeRepainter ? { robeRepainter, robeOps } : {}) });
  const stop = async () => {
    await app.close();
    await h.close();
    process.exit(0);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
