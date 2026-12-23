import { loadAdminConfig } from '../config';
import { connect } from '../db/db';
import { R2MediaBackend } from '../media/r2';
import { purgePending } from './delete';

/**
 * ADMIN JOB: finishes the purge of closed accounts (the sweep that POST /v1/admin/purge also runs). As a Cloud Run job it needs the R2_* settings
 * (to remove files) besides DATABASE_URL and CORE_ENV; without R2 it only works when there are no files to remove.
 *   gcloud run jobs execute obolo-core-admin --args=dist/account/purgeCli.js --wait
 */
export async function purgeMain(env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const cfg = loadAdminConfig(env);
  const h = connect(cfg.DATABASE_URL, 2);
  try {
    const backend = env.R2_ACCOUNT_ID && env.R2_BUCKET && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
      ? new R2MediaBackend({ accountId: env.R2_ACCOUNT_ID, bucket: env.R2_BUCKET, accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, ...(env.R2_ENDPOINT ? { endpoint: env.R2_ENDPOINT } : {}) })
      : { presignPut: async () => '', probe: async () => null, putObject: async () => undefined, remove: async () => { throw new Error('R2 is not configured for this job'); } };
    const r = await purgePending({ db: h.db, backend, clock: () => new Date() }, 100);
    console.log(JSON.stringify(r));
  } finally {
    await h.close();
  }
}
if (require.main === module) purgeMain().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
