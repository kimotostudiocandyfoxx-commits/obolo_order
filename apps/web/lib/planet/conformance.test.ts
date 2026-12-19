import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHECKS, checkPlanet, isBuilt } from './conformance';
import { PLANETS, PLANET_IDS } from './planets';

/**
 * Planet conformance (design/spec/planet-conformance.md): every planet checked the same way. A built planet must pass every hard item;
 * soft items (owner review) and not-built planets only report. `node scripts/planet-check.mjs --planet <id>` prints the same items as a
 * table with the scene / perf checks.
 */
// scripts/planet-check.mjs reads the results from here (PLANET_CHECK_OUT = a JSON file path)
if (process.env.PLANET_CHECK_OUT) fs.writeFileSync(process.env.PLANET_CHECK_OUT, JSON.stringify(Object.fromEntries(PLANET_IDS.map((id) => [id, { built: isBuilt(PLANETS[id]), results: checkPlanet(id) }]))));

describe.each(PLANET_IDS)('planet conformance: %s', (id) => {
  const results = checkPlanet(id);
  for (const r of results)
    it(`[${id}] ${r.id} ${r.status === 'not built' ? '(not built)' : ''}`, () => {
      // the table line is in the message when it fails
      expect(r.status === 'fail' ? `${r.id}: ${r.detail} (${r.rule})` : 'ok').toBe('ok');
    });
  it(`[${id}] is ${isBuilt(PLANETS[id]) ? 'built' : 'not built (borrows Jupiter\'s world)'}`, () => expect(results).toHaveLength(CHECKS.length));
});

/** static checks over the template folders every planet runs on (R-LOOK-02 no glow, R-LOOK-03 no emoji / "AI" on screen) */
describe('template code: no glow, no emoji, no "AI" on screen', () => {
  const ROOTS = ['components/meadow', 'components/sky', 'components/planet', 'components/interior', 'components/oshi', 'components/showtime', 'components/frame'];
  const files = ROOTS.flatMap((r) => {
    const out: string[] = [];
    const walk = (d: string) => {
      if (!fs.existsSync(d)) return;
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, e.name);
        if (e.isDirectory()) walk(f);
        else if (/\.(tsx|ts)$/.test(e.name) && !/\.test\./.test(e.name)) out.push(f);
      }
    };
    walk(path.join(process.cwd(), r));
    return out;
  });
  it('finds the template files', () => expect(files.length).toBeGreaterThan(20));
  it('uses no bloom / glow post effects', () => {
    const hits = files.filter((f) => /UnrealBloomPass|BloomEffect|SelectiveBloom/.test(fs.readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
  it('shows no emoji (string literals and JSX text)', () => {
    const hits: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
      if (/\p{Extended_Pictographic}/u.test(src.replace(/[©®™↔↕↖↗↘↙⌚⌛]/g, ''))) hits.push(path.relative(process.cwd(), f));
    }
    expect(hits).toEqual([]);
  });
  it('never puts the word "AI" in a Japanese UI string', () => {
    const hits: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(['"`])([^'"`\n]*[\u3040-\u30ff\u4e00-\u9fff][^'"`\n]*)\1/g)) if (/(^|[^A-Za-z])AI([^A-Za-z]|$)/.test(m[2])) hits.push(`${path.relative(process.cwd(), f)}: ${m[2]}`);
    }
    expect(hits).toEqual([]);
  });
});
