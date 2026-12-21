import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Guard: the root layout must stay the real one (a 3-line dev stub of it once reached main and broke the production build). */
describe('root layout', () => {
  const src = readFileSync(join(__dirname, 'layout.tsx'), 'utf8');
  it('is the full layout, not a stub', () => { expect(src.split('\n').length).toBeGreaterThanOrEqual(40); });
  it('imports and renders AuthProvider and I18nProvider', () => {
    for (const n of ['AuthProvider', 'I18nProvider']) { expect(src).toMatch(new RegExp(`import[^;]*\\b${n}\\b`)); expect(src).toContain(`<${n}`); }
  });
});
