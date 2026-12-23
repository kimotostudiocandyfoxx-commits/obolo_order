/**
 * Sets the CORS rules of the core's media bucket (owner step, once; safe to run again). Reads the same R2_* settings as the service:
 *   R2_ACCOUNT_ID=... R2_BUCKET=... R2_ACCESS_KEY_ID=... R2_SECRET_ACCESS_KEY=... pnpm --filter @obolo/core r2-cors
 *   extra origins: CORS_ORIGINS=https://staging.example.com,... ; print only: add  --dry
 * The API token must be allowed to edit bucket settings ("Admin Read & Write"); an "Object Read & Write" token gets 403 here, in which case
 * paste the same rules in the Cloudflare dashboard (bucket > Settings > CORS policy; the runbook has the JSON).
 */
import { DEFAULT_FILE_ORIGINS, corsXml, putBucketCors } from '../src/media/bucketCors';

async function main() {
  const extra = (process.env.CORS_ORIGINS ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  const origins = [...new Set([...DEFAULT_FILE_ORIGINS, ...extra])];
  if (process.argv.includes('--dry')) {
    console.log(corsXml(origins));
    return;
  }
  const need = ['R2_ACCOUNT_ID', 'R2_BUCKET', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'] as const;
  const missing = need.filter((k) => !process.env[k]);
  if (missing.length) throw new Error(`missing: ${missing.join(', ')}`);
  const status = await putBucketCors({ accountId: process.env.R2_ACCOUNT_ID!, bucket: process.env.R2_BUCKET!, accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!, origins, ...(process.env.R2_ENDPOINT ? { endpoint: process.env.R2_ENDPOINT } : {}) });
  console.log(status >= 200 && status < 300 ? `CORS set on ${process.env.R2_BUCKET} for: ${origins.join(', ')}` : `CORS NOT set: the store answered ${status}`);
  if (status < 200 || status >= 300) process.exit(1);
}
main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
