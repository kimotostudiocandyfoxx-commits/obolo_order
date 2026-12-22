import { loadConfig } from './config';
import { buildApp } from './app';
import { connect, guardEnvironment, migrate } from './db/db';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { RunwareFigureGenerator } from './figure/runware';
import { sharpImageOps } from './figure/imageOps';
import type { FigureGenerator } from './figure/types';

async function main() {
  const cfg = loadConfig();
  const h = connect(cfg.DATABASE_URL);
  // Cloud Run starts several instances; the migration runner is idempotent, but real environments migrate by hand (db:migrate)
  if (cfg.CORE_ENV === 'test') await migrate(h.sql);
  await guardEnvironment(h, cfg.CORE_ENV);
  // the real figure generator exists only when asked for (FACE_FIGURE_ENABLED + FIGURE_GENERATOR=runware): it needs the `sharp` package, which is NOT a dependency yet
  // (owner decision: adding it changes package.json / the lockfile). Without it the process refuses to start rather than pretend. The fake generator is built by buildApp (test env only).
  let figureGenerator: FigureGenerator | undefined;
  if (cfg.FACE_FIGURE_ENABLED && cfg.FIGURE_GENERATOR === 'runware') {
    let sharp: unknown;
    try {
      sharp = createRequire(__filename)('sharp');
    } catch {
      throw new Error('FIGURE_GENERATOR=runware needs the "sharp" package (not installed)');
    }
    figureGenerator = new RunwareFigureGenerator({ apiKey: cfg.RUNWARE_API_KEY!, ops: sharpImageOps(sharp as Parameters<typeof sharpImageOps>[0]), robeRef: readFileSync(cfg.FIGURE_ROBE_REF_PATH!), yenPerUsd: 160, userCapYen: cfg.FIGURE_USER_CAP_YEN });
  }
  const app = buildApp({ cfg, db: h.db, ping: h.ping, ...(figureGenerator ? { figureGenerator } : {}) });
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
