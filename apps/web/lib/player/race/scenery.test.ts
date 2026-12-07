import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { SCENES, firstScene, sceneIndex, scenesFor } from './scenery';

describe('client 2026-12-08 (レースの景色が途中で変わる): the race scenery sections', () => {
  it("starts from the mode's own sky and visits every scene once", () => {
    for (const m of ['ageage', 'rapper', 'emo', 'chill']) {
      const s = scenesFor(m);
      expect(s[0].id).toBe(firstScene(m));
      expect(new Set(s.map((x) => x.id)).size).toBe(Object.keys(SCENES).length);
    }
  });

  it('changes every two picks and wraps round', () => {
    expect([0, 1, 2, 3, 4, 9, 10].map((p) => sceneIndex(p, 5))).toEqual([0, 0, 1, 1, 2, 4, 0]);
    expect(sceneIndex(7, 0)).toBe(0);
  });

  it('every sky picture exists', () => {
    for (const s of Object.values(SCENES)) expect(existsSync(join(__dirname, '../../../public', s.src)), s.src).toBe(true);
  });
});
