import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CART, roofBlocks, wheelTurn } from './marsCartMount';
import { GLASSES_TUNE } from './glasses';
import { MOUNT_TUNE } from './rider';

const glb = (n: string) => { const b = readFileSync(fileURLToPath(new URL(`../../public/mars/${n}.glb`, import.meta.url))); return { bytes: b.length, json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) }; };
describe('Mars popcorn cart mount', () => {
  it('wheels roll with the road: one turn per circumference, backwards backwards, sideways not at all', () => {
    const r = 0.19; expect(wheelTurn(0, 2 * Math.PI * r, 0, 1, r)).toBeCloseTo(2 * Math.PI, 6); expect(wheelTurn(0, -1, 0, 1, r)).toBeLessThan(0); expect(wheelTurn(1, 0, 0, 1, r)).toBeCloseTo(0, 9); expect(wheelTurn(1, 1, 0, 1, 0)).toBe(0);
  });
  it('the awning counts as in the way from above and behind, not from the front or the side at eye level', () => {
    const roof = { z: -0.3, hx: 0.5, hz: 0.5, y0: 1.28, y1: 1.65 }, head: [number, number, number] = [0, 1, -0.3], road: [number, number, number] = [0, 0, 3];
    expect(roofBlocks([0, 7, -6], head, roof)).toBe(true); expect(roofBlocks([0, 2.4, -4], road, roof)).toBe(true); // riding cameras
    expect(roofBlocks([0, 1.4, 8], head, roof)).toBe(false); expect(roofBlocks([8, 1.3, 0], head, roof)).toBe(false); // portraits
  });
  it('models: a body, four wheels on two axles at wheel height, a separate awning, small files', () => {
    const c = glb('bati-cart'); const by = Object.fromEntries(c.json.nodes.map((n: { name: string; translation?: number[] }) => [n.name, n.translation])); expect(Object.keys(by).sort()).toEqual(['body', 'wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']);
    for (const w of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) expect(Math.abs(by[w][1] - CART.wheelR)).toBeLessThan(0.006); expect(by.wheelFL[0]).toBeCloseTo(-by.wheelFR[0], 1); expect(by.wheelFL[2]).toBeGreaterThan(by.wheelRL[2]);
    expect(glb('bati-awning').json.nodes.length).toBe(1); expect(c.bytes + glb('bati-awning').bytes).toBeLessThan(400_000);
  });
  it('has its own seat and glasses tune', () => { expect(MOUNT_TUNE.popcart).toBeTruthy(); expect(GLASSES_TUNE.popcart.er).toBeGreaterThan(0.05); });
});
