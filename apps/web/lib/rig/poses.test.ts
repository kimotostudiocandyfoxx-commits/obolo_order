import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accentAt, posesFor, type PoseLib } from './poses';

const lib: PoseLib = {
  cats: { doya: 'ドヤ' },
  views: {},
  poses: {
    doya_armscross: { cat: 'doya', ja: '腕組みドヤ', mood: ['proud'], tr: ['まかせて', '余裕'], expr: 'smile', accent: 'bob', views: ['doya_armscross'] },
    re_shock: { cat: 're', ja: 'びっくり', mood: ['surprised'], tr: ['まじ', '！？'], expr: 'surprise', accent: 'pop', views: ['re_shock'] },
    em_cry: { cat: 'em', ja: '泣く', mood: ['sad'], tr: ['えーん'], expr: 'sad', accent: 'sway', views: ['em_cry'] },
  },
};

describe('pose library', () => {
  it('picks poses by the words of a chat line first, then by the feeling', () => {
    expect(posesFor(lib, 'まかせて！')[0]).toBe('doya_armscross');
    expect(posesFor(lib, 'え、まじ？')[0]).toBe('re_shock');
    expect(posesFor(lib, 'ふーん', 'sad')).toEqual(['em_cry']);
    expect(posesFor(lib, 'ふーん')).toEqual([]);
  });
  it('accents stay small and settle (no puppet-like swings)', () => {
    for (const a of ['bob', 'float', 'pop', 'sway', 'none'] as const)
      for (let t = 0; t < 4; t += 0.05) {
        const x = accentAt(a, t);
        expect(Math.abs(x.lift)).toBeLessThan(0.06);
        expect(Math.abs(x.scale - 1)).toBeLessThan(0.06);
      }
    expect(accentAt('pop', 3).scale).toBeCloseTo(1, 3);
  });
  it('the shipped library: every pose has its painted views, pictures and a face window; ids never clash with the rig', () => {
    const base = join(__dirname, '..', '..', 'public', 'rig', 'member-43');
    const shipped = JSON.parse(readFileSync(join(base, 'poses', 'poses.json'), 'utf8')) as PoseLib;
    const rig = JSON.parse(readFileSync(join(base, 'rig.json'), 'utf8')) as { views: Record<string, unknown> };
    expect(Object.keys(shipped.poses).length).toBeGreaterThanOrEqual(40);
    for (const [id, m] of Object.entries(shipped.poses)) {
      expect(m.views[0]).toBe(id);
      expect(m.ja.length).toBeGreaterThan(0);
      for (const v of m.views) {
        const view = shipped.views[v];
        expect(view, v).toBeTruthy();
        expect(rig.views[v], `${v} clashes with a rig view`).toBeUndefined();
        expect(view.parts.map((p) => p.id)).toEqual(['all', 'face']);
        for (const p of view.parts) expect(existsSync(join(base, p.src)), p.src).toBe(true);
      }
    }
    for (const e of ['fox', 'cat', 'rabbit', 'bear', 'hamster']) {
      const ears = JSON.parse(readFileSync(join(base, 'poses', 'ears', `${e}.json`), 'utf8')) as Record<string, { parts: { src: string }[] }>;
      for (const v of Object.keys(shipped.views)) for (const p of ears[v]?.parts ?? []) expect(existsSync(join(base, p.src)), p.src).toBe(true);
      expect(Object.keys(ears).length).toBe(Object.keys(shipped.views).length);
    }
  });
});
