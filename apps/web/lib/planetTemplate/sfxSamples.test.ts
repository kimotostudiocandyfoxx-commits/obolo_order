import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SAMPLE_URLS } from './sfx';

describe('client 2026-12-07: recorded effects (Kenney CC0)', () => {
  it('every sample file is in public/sfx and listed in docs/sfx/LICENSES.md', () => {
    const lic = readFileSync(join(__dirname, '../../../../docs/sfx/LICENSES.md'), 'utf8');
    for (const url of Object.values(SAMPLE_URLS)) {
      expect(existsSync(join(__dirname, '../../public', url)), url).toBe(true);
      expect(lic, url).toContain(url.replace(/^\//, 'apps/web/public/'));
    }
  });
});
