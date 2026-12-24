import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Nothing the core adds may deploy from a push to a branch. These read the workflow files as text (they are in the repo, so the test
 * is skipped only where a sparse checkout lacks them). The old deploy-api.yml is not edited by the core work (checked in review: git diff).
 */
const dir = resolve(__dirname, '../../../.github/workflows');
const read = (f: string) => readFileSync(resolve(dir, f), 'utf8');
const have = existsSync(resolve(dir, 'deploy-core.yml'));
const onBlock = (text: string) => text.split(/^on:\s*$/m)[1]?.split(/^\S/m)[0] ?? '';

describe.skipIf(!have)('core workflows', () => {
  it('deploy-core.yml runs only by hand or from a core-v* tag: no branches, no paths', () => {
    const on = onBlock(read('deploy-core.yml'));
    expect(on).toContain('workflow_dispatch');
    expect(on).toMatch(/tags:\s*\['core-v\*'\]/);
    expect(on).not.toMatch(/branches/);
    expect(on).not.toMatch(/paths/);
    expect(on).not.toMatch(/pull_request/);
    expect(on).not.toMatch(/schedule|workflow_run|workflow_call/);
  });
  it('deploy-core.yml deploys only the test service and never the old API', () => {
    const t = read('deploy-core.yml');
    expect(t).toContain('SERVICE: obolo-core');
    expect(t).not.toMatch(/obolo-api\b/);
    expect(t).toContain('CORE_ENV=real');
    expect(t).toContain('CORE_DEV_AUTH=off');
    expect(t).toContain('vars.CORE_DEPLOY_ENABLED');
  });
  it('core-ci.yml has no deploy step, no cloud auth and no secrets', () => {
    const t = read('core-ci.yml').replace(/^\s*#.*$/gm, ''); // comments may say "no secrets"
    expect(t).not.toMatch(/deploy-cloudrun|google-github-actions|secrets\.|id-token/);
  });
  it('no workflow other than the existing API ones names apps/core or the core service', () => {
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.yml') && !['core-ci.yml', 'deploy-core.yml', 'chibi2d-glasses-lab.yml', 'head3d-e2e.yml', 'seed-demo-cast.yml'].includes(x))) {
      expect(read(f), f).not.toMatch(/apps\/core|obolo-core/);
    }
  });
  it('the chibi2d lab workflow (mode F, stage 2B) reads the face-figure adapter source only: dispatch-only, no deploy, no cloud service, never the core service', () => {
    const t = read('chibi2d-glasses-lab.yml').replace(/^\s*#.*$/gm, '');
    expect(onBlock(t)).toMatch(/workflow_dispatch/);
    expect(onBlock(t)).not.toMatch(/push|pull_request|schedule/);
    expect(t).not.toMatch(/deploy-cloudrun|obolo-core|SERVICE:|gcloud run/);
    expect((t.match(/apps\/core[^\s]*/g) ?? []).every((m) => m === 'apps/core/src/figure')).toBe(true);
  });
  it('the head3d lab workflow (stage 3B) reads the head3d adapter source only: dispatch-only, no deploy, no cloud service, never the core service, never prints a key', () => {
    const t = read('head3d-e2e.yml').replace(/^\s*#.*$/gm, '');
    expect(onBlock(t)).toMatch(/workflow_dispatch/);
    expect(onBlock(t)).not.toMatch(/push|pull_request|schedule/);
    expect(t).not.toMatch(/deploy-cloudrun|obolo-core|SERVICE:|gcloud run/);
    expect((t.match(/apps\/core[^\s]*/g) ?? []).every((m) => m === 'apps/core/src/head3d')).toBe(true);
    // the key is exported to the step's environment and never echoed (the only echo names the SOURCE of the key, not the value)
    expect(t.replace(/^.*::add-mask::.*$/gm, '')).not.toMatch(/echo[^\n]*\$\{?(K|GH_RUNWARE_KEY|RUNWARE_API_KEY)\b/); // `echo ::add-mask::$K` hides the value from the log
    expect(t).not.toMatch(/set -x|--verbose|printenv|\benv\s*\|/);
  });
  it('seed-demo-cast.yml (the operator-only demo cast) is dispatch-only, never deploys the service, masks the address, takes inputs only through env, keeps every key in Secret Manager', () => {
    const raw = read('seed-demo-cast.yml');
    const t = raw.replace(/^\s*#.*$/gm, '');
    expect(onBlock(t)).toMatch(/workflow_dispatch/);
    expect(onBlock(t)).not.toMatch(/push|pull_request|schedule|workflow_run|workflow_call|tags/);
    expect(t).not.toMatch(/deploy-cloudrun|gcloud run deploy|--allow-unauthenticated|SERVICE:/); // the job is deployed with `gcloud run jobs deploy`; the service never
    expect(t).toMatch(/gcloud run jobs deploy "\$JOB"/);
    expect(t).toMatch(/add-mask::\$IN_EMAIL/);
    // no ${{ inputs.* }} inside a run: script (injection): they appear only on `env:` lines
    for (const line of t.split('\n').filter((l) => /\$\{\{\s*inputs\./.test(l))) expect(line.trim()).toMatch(/^[A-Z_]+: \$\{\{ inputs\.[a-z_]+ \}\}$/);
    expect(t).not.toMatch(/set -x|--verbose|printenv|\benv\s*\|/);
    expect(t.replace(/^.*::add-mask::.*$/gm, '')).not.toMatch(/echo[^\n]*\$\{?IN_EMAIL/); // only the masking line may name it
    // every credential is a Secret Manager reference; none is a literal or a GitHub secret
    expect(t).not.toMatch(/secrets\./);
    for (const s of ['obolo-core-database-url', 'obolo-core-auth-pepper', 'obolo-core-r2-access-key-id', 'obolo-core-r2-secret-access-key', 'obolo-core-runware-api-key']) expect(t).toContain(`${s}:latest`);
    // the cast uses the member gates: never switched on by this file, only mirrored from the service's own repository variables
    expect(t).toContain('FACE_FIGURE_ENABLED=${F}');
    expect(t).toContain('CORE_ENV=real');
    expect(t).toContain('dist/cast/castCli.js');
    expect(t).toContain('CAST_HERO_PREFIX=${IN_HERO}'); // the hero can be given by user-id prefix instead of the address
    expect(t).toMatch(/give owner_email OR hero_user_prefix/);
  });
  it('the old deploy-api.yml still deploys apps/api only (its push filter is the original one)', () => {
    const on = onBlock(read('deploy-api.yml'));
    expect(on).toContain(`paths: ['apps/api/**', 'packages/**', 'pnpm-lock.yaml', 'RELEASE.md']`);
  });
});

/** the staging settings in deploy-core.yml are real: they load as a core configuration, and the app then behaves as the workflow's Check step expects */
describe.skipIf(!have)('deploy-core.yml: the real service', () => {
  const t = have ? read('deploy-core.yml') : '';
  const block = (name: string): string[] => {
    const out: string[] = [];
    for (const raw of (t.split(new RegExp(`^\\s+${name}: \\|\\s*$`, 'm'))[1] ?? '').split('\n')) {
      const l = raw.trim();
      if (!l) {
        if (out.length) break; // a block scalar ends at the first blank line in this file
        continue;
      }
      if (/^[A-Z0-9_]+=/.test(l)) out.push(l);
    }
    return out;
  };
  const VARS: Record<string, string> = { CORE_MAIL_FROM: 'OBOLO ORDER <login@mail.example.com>', CORE_R2_ACCOUNT_ID: 'acct123', CORE_R2_BUCKET: 'obolo-core-media', CORE_MEDIA_PUBLIC_BASE: 'https://pub-x.r2.dev', CORE_CORS_ORIGINS: '' };
  const envOf = (): Record<string, string> => {
    const env: Record<string, string> = {};
    for (const l of block('env_vars')) {
      const [k, ...rest] = l.split('=');
      env[k] = rest.join('=').replace(/\$\{\{\s*github\.sha\s*\}\}/g, 'abc123').replace(/\$\{\{\s*vars\.CORE_FIGURE_ENABLED == 'true' && vars\.CORE_HEAD3D_ENABLED == 'true' && '(\w+)' \|\| '(\w+)'\s*\}\}/g, (_m, a: string, b: string) => (VARS.CORE_FIGURE_ENABLED === 'true' && VARS.CORE_HEAD3D_ENABLED === 'true' ? a : b)).replace(/\$\{\{\s*vars\.CORE_FIGURE_ENABLED == 'true' && '(\w+)' \|\| '(\w+)'\s*\}\}/g, (_m, a: string, b: string) => (VARS.CORE_FIGURE_ENABLED === 'true' ? a : b)).replace(/\$\{\{\s*vars\.(\w+)(?:\s*\|\|\s*'([^']*)')?\s*\}\}/g, (_m, n: string, d?: string) => VARS[n] || d || '');
    }
    return env;
  };
  const figureOn = (on: boolean, cap?: string) => { const keep = { ...VARS }; VARS.CORE_FIGURE_ENABLED = on ? 'true' : ''; if (cap) VARS.CORE_FIGURE_TOTAL_CAP_YEN = cap; const e = envOf(); for (const k of Object.keys(VARS)) delete VARS[k]; Object.assign(VARS, keep); return e; };
  const secretNames = () => block('secrets').map((l) => l.split('=')[0]);

  it('keeps the safe switches: dev login off, invite-only sign-up, real mail, every face flag false, no old API', () => {
    const e = envOf();
    expect(e).toMatchObject({ CORE_ENV: 'real', CORE_DEV_AUTH: 'off', AUTH_NATIVE_ENABLED: 'true', AUTH_SIGNUP_ENABLED: 'true', MAIL_REAL_ENABLED: 'true', FACE_PHOTO_ENABLED: 'false', LEGAL_GATE_L1_L12_PASSED: 'false', FACE_FIGURE_ENABLED: 'false', TRUST_PROXY_HOPS: '1' });
    expect(e.OLD_API_URL).toBeUndefined();
    expect(t.replace(/^\s*#.*$/gm, '')).not.toMatch(/OLD_API_URL|CORE_OLD_API_URL/);
  });
  it('face generation is OFF unless the repository variable CORE_FIGURE_ENABLED=true; then the three face flags, the real generator, the cap and the Runware secret come with it', () => {
    // unset: exactly the old settings (all face flags false, nothing runs: cap 0, no Runware key mounted)
    const off = figureOn(false);
    expect(off).toMatchObject({ FACE_PHOTO_ENABLED: 'false', LEGAL_GATE_L1_L12_PASSED: 'false', FACE_FIGURE_ENABLED: 'false', FIGURE_GENERATOR: 'fake', FIGURE_TOTAL_CAP_YEN: '0' });
    const c = t.replace(/^\s*#.*$/gm, '');
    expect(c).toContain("${{ vars.CORE_FIGURE_ENABLED == 'true' && 'RUNWARE_API_KEY=obolo-core-runware-api-key:latest' || '' }}"); // the key is mounted only when enabled
    expect(secretNames()).not.toContain('RUNWARE_API_KEY');
    expect(c.match(/RUNWARE_API_KEY=/g)).toHaveLength(1); // only the secret mount; never a literal key
    // enabled: still the real environment, default cap 0 (nothing runs until the owner sets a cap)
    expect(figureOn(true)).toMatchObject({ FACE_PHOTO_ENABLED: 'true', LEGAL_GATE_L1_L12_PASSED: 'true', FACE_FIGURE_ENABLED: 'true', FIGURE_GENERATOR: 'runware', FIGURE_TOTAL_CAP_YEN: '0', CORE_ENV: 'real', CORE_DEV_AUTH: 'off' });
    expect(figureOn(true, '3000').FIGURE_TOTAL_CAP_YEN).toBe('3000');
    expect(c).toContain("vars.CORE_FIGURE_TOTAL_CAP_YEN || '0'");
    // the variable is optional: the preflight does not demand it
    expect(c.slice(c.indexOf('Preflight'), c.indexOf('google-github-actions/auth'))).not.toContain('CORE_FIGURE');
  });
  const head3dOn = (fig: boolean, head: boolean, extra: Record<string, string> = {}) => { const keep = { ...VARS }; VARS.CORE_FIGURE_ENABLED = fig ? 'true' : ''; VARS.CORE_HEAD3D_ENABLED = head ? 'true' : ''; Object.assign(VARS, extra); const e = envOf(); for (const k of Object.keys(VARS)) delete VARS[k]; Object.assign(VARS, keep); return e; };
  it('the 3D head is OFF unless BOTH CORE_FIGURE_ENABLED and CORE_HEAD3D_ENABLED are true; cap 0 = closed; one head at a time; the avatar cap is shared (default 74 yen)', () => {
    for (const [fig, head] of [[false, false], [true, false], [false, true]] as const) expect(head3dOn(fig, head)).toMatchObject({ HEAD3D_ENABLED: 'false', HEAD3D_GENERATOR: 'fake', HEAD3D_TOTAL_CAP_YEN: '0' });
    const on = head3dOn(true, true);
    expect(on).toMatchObject({ HEAD3D_ENABLED: 'true', HEAD3D_GENERATOR: 'runware', HEAD3D_TOTAL_CAP_YEN: '0', HEAD3D_MAX_CONCURRENT: '1', AVATAR_USER_CAP_YEN: '74', HEAD3D_USER_CAP_YEN: '74', HEAD3D_TIMEOUT_SECONDS: '420', CORE_ENV: 'real', CORE_DEV_AUTH: 'off' });
    expect(head3dOn(true, true, { CORE_HEAD3D_TOTAL_CAP_YEN: '6100', CORE_AVATAR_USER_CAP_YEN: '80', CORE_HEAD3D_MAX_CONCURRENT: '2' })).toMatchObject({ HEAD3D_TOTAL_CAP_YEN: '6100', AVATAR_USER_CAP_YEN: '80', HEAD3D_USER_CAP_YEN: '80', HEAD3D_MAX_CONCURRENT: '2' });
    // no new secret: the head goes through the SAME Runware key (Tripo is a Runware model), and no literal key is in the file
    const c = t.replace(/^\s*#.*$/gm, '');
    expect(c.match(/RUNWARE_API_KEY=/g)).toHaveLength(1);
    expect(secretNames()).not.toContain('RUNWARE_API_KEY');
    expect(c).not.toMatch(/TRIPO/i);
  });
  it('the in-process head job has the memory it needs: at least 2 GiB, CPU always allocated, a request time that covers a head', () => {
    const gi = Number(t.match(/--memory=(\d+)Gi/)?.[1]);
    expect(gi).toBeGreaterThanOrEqual(2);
    expect(t).toMatch(/--no-cpu-throttling/);
    expect(Number(t.match(/--timeout=(\d+)/)?.[1])).toBeGreaterThanOrEqual(300);
  });
  it('both head-related settings load as a valid core configuration when everything is on (a typo would crash-loop the revision)', async () => {
    const { loadConfig } = await import('../src/config');
    const secrets = { DATABASE_URL: 'postgres://u:p@/db?host=/cloudsql/x', AUTH_PEPPER: 'p'.repeat(40), MAIL_API_KEY: 're_xxxxxxxx', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'sec', RUNWARE_API_KEY: 'rw_xxxxxxxx', FIGURE_ROBE_REF_PATH: '/app/assets/figure/robe-ref.webp' /* the Dockerfile sets it */ };
    const cfg = loadConfig({ ...head3dOn(true, true, { CORE_HEAD3D_TOTAL_CAP_YEN: '6100' }), ...secrets });
    expect(cfg.HEAD3D_ENABLED).toBe(true); expect(cfg.AVATAR_USER_CAP_YEN).toBe(74); expect(cfg.HEAD3D_TOTAL_CAP_YEN).toBe(6100);
    const off = loadConfig({ ...head3dOn(false, false), ...secrets, RUNWARE_API_KEY: undefined as never });
    expect(off.HEAD3D_ENABLED).toBe(false);
  });
  it('is the REAL service: obolo-core, own jobs, own instance and database defaults, no min-instances=1, no test names left', () => {
    const c = t.replace(/^\s*#.*$/gm, '');
    expect(c).toContain('SERVICE: obolo-core\n');
    expect(c).toContain('MIGRATE_JOB: obolo-core-migrate');
    expect(c).toContain('ADMIN_JOB: obolo-core-admin');
    expect(c).toContain('asia-northeast1:obolo-core-pg2');
    expect(c).toContain('vars.CORE_CLOUDSQL_INSTANCE');
    expect(c).toContain("vars.CORE_R2_BUCKET || 'obolo-core-media'");
    expect(c).toContain('vars.CORE_MEDIA_PUBLIC_BASE');
    expect(c).toMatch(/--min-instances=0\b/);
    expect(c).not.toMatch(/min-instances=[1-9]/);
    expect(c).not.toMatch(/obolo-core-test|CORE_ENV=test|CORE_TEST_|core-test-v|obolo_core_test/);
    expect(c).not.toMatch(/CORE_SKIP_JOBS/); // the real service never migrates by itself: the migration job is not optional
  });
  it('the figure job can run: CPU always allocated and at least 120 s per request', () => {
    expect(t).toMatch(/--no-cpu-throttling/);
    const secs = Number(t.match(/--timeout=(\d+)/)?.[1]);
    expect(secs).toBeGreaterThanOrEqual(120);
  });
  it('keeps secrets out of the file: every key is read from Secret Manager, nothing from ${{ secrets.* }}', () => {
    expect(t.replace(/^\s*#.*$/gm, '')).not.toMatch(/secrets\.[A-Z]/);
    expect(secretNames().sort()).toEqual(['AUTH_PEPPER', 'DATABASE_URL', 'MAIL_API_KEY', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']);
    for (const l of block('secrets')) expect(l).toMatch(/=obolo-core-[a-z0-9-]+:latest$/);
  });
  it('the settings plus the secrets load as a valid core configuration (a typo here would crash-loop the revision)', async () => {
    const { loadConfig } = await import('../src/config');
    const secrets = { DATABASE_URL: 'postgres://u:p@/db?host=/cloudsql/x', AUTH_PEPPER: 'p'.repeat(40), MAIL_API_KEY: 're_xxxxxxxx', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'sec' };
    const cfg = loadConfig({ ...envOf(), ...secrets });
    expect(cfg.devAuth).toBe(false);
    expect(cfg.R2_BUCKET).toBe('obolo-core-media');
    expect(cfg.DB_POOL_MAX).toBeLessThanOrEqual(5); // the Cloud SQL instance is shared with the old API
  });
  it('the runtime answers what the Check step demands: db ok, no dev login, CORS + Vary for the web, none for a stranger', async () => {
    const { makeWorld } = await import('./setup');
    const { loadConfig } = await import('../src/config');
    const cfg = loadConfig({ ...envOf(), DATABASE_URL: 'unused', LOG_LEVEL: 'silent', AUTH_PEPPER: 'p'.repeat(40), MAIL_API_KEY: 're_xxxxxxxx', R2_ACCESS_KEY_ID: 'id', R2_SECRET_ACCESS_KEY: 'sec' });
    const w = await makeWorld({ cfg });
    const h = (await w.app.inject({ method: 'GET', url: '/health' })).body;
    expect((await w.app.inject({ method: 'GET', url: '/healthz' })).body).toBe(h); // same answer on the old path (local runs)
    expect(h).toContain('"db":"ok"');
    expect(h).toContain('"env":"real"');
    expect(h).toContain('"test":false');
    expect(h).toContain('"devAuth":false');
    expect(h).toContain('"sha":"abc123"');
    expect((await w.app.inject({ method: 'GET', url: '/v1/me/profile', headers: { 'x-dev-user': '00000000-0000-4000-8000-000000000000' } })).statusCode).toBe(401);
    const ok = await w.app.inject({ method: 'OPTIONS', url: '/v1/me/profile', headers: { origin: 'https://obolo.life', 'access-control-request-method': 'PUT' } });
    expect(ok.headers['access-control-allow-origin']).toBe('https://obolo.life');
    expect(String(ok.headers.vary)).toMatch(/Origin/i);
    const no = await w.app.inject({ method: 'OPTIONS', url: '/v1/me/profile', headers: { origin: 'https://evil.example', 'access-control-request-method': 'PUT' } });
    expect(no.headers['access-control-allow-origin']).toBeUndefined();
    await w.app.close();
  });
  it('runs migrations as a step before the deploy, and the Dockerfile carries the robe reference and sharp', () => {
    expect(t.indexOf('Migrate the database')).toBeGreaterThan(0);
    expect(t.indexOf('Migrate the database')).toBeLessThan(t.indexOf('deploy-cloudrun'));
    expect(t).toContain('dist/db/migrate-cli.js');
    const docker = readFileSync(resolve(__dirname, '../Dockerfile'), 'utf8');
    expect(docker).toContain('i2-uranus-gpt.webp');
    expect(docker).toContain('FIGURE_ROBE_REF_PATH=');
    expect(existsSync(resolve(__dirname, '../../../design/style-ac/planetmini/d2/out/i2-uranus-gpt.webp')) || !existsSync(resolve(__dirname, '../../../design'))).toBe(true);
    expect(JSON.parse(readFileSync(resolve(__dirname, '../package.json'), 'utf8')).dependencies.sharp).toBeTruthy();
  });
  it("the deploy Check uses /health, never /healthz (Cloud Run's front end reserves /healthz and answers 404 before the container)", () => {
    const check = t.slice(t.indexOf('- name: Check')).replace(/^\s*#.*$/gm, '');
    expect(check).toMatch(/\$URL\/health"/);
    expect(check).not.toMatch(/healthz/);
    for (const k of ['"db":"ok"', '"env":"real"', '"test":false', '"devAuth":false']) expect(check).toContain(k);
  });
});
