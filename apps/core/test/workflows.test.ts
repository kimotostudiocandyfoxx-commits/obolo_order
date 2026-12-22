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
  it('deploy-core.yml runs only by hand or from a core-test-v* tag: no branches, no paths', () => {
    const on = onBlock(read('deploy-core.yml'));
    expect(on).toContain('workflow_dispatch');
    expect(on).toMatch(/tags:\s*\['core-test-v\*'\]/);
    expect(on).not.toMatch(/branches/);
    expect(on).not.toMatch(/paths/);
    expect(on).not.toMatch(/pull_request/);
    expect(on).not.toMatch(/schedule|workflow_run|workflow_call/);
  });
  it('deploy-core.yml deploys only the test service and never the old API', () => {
    const t = read('deploy-core.yml');
    expect(t).toContain('SERVICE: obolo-core-test');
    expect(t).not.toMatch(/obolo-api\b/);
    expect(t).toContain('CORE_ENV=test');
    expect(t).toContain('CORE_DEV_AUTH=off');
    expect(t).toContain('vars.CORE_DEPLOY_ENABLED');
  });
  it('core-ci.yml has no deploy step, no cloud auth and no secrets', () => {
    const t = read('core-ci.yml').replace(/^\s*#.*$/gm, ''); // comments may say "no secrets"
    expect(t).not.toMatch(/deploy-cloudrun|google-github-actions|secrets\.|id-token/);
  });
  it('no workflow other than the existing API ones names apps/core or the core service', () => {
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.yml') && !['core-ci.yml', 'deploy-core.yml', 'chibi2d-glasses-lab.yml'].includes(x))) {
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
  it('the old deploy-api.yml still deploys apps/api only (its push filter is the original one)', () => {
    const on = onBlock(read('deploy-api.yml'));
    expect(on).toContain(`paths: ['apps/api/**', 'packages/**', 'pnpm-lock.yaml', 'RELEASE.md']`);
  });
});
