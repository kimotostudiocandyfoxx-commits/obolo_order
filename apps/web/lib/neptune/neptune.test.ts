import { describe, expect, it } from 'vitest';
import { isEvenOshiRing } from '@/lib/planet/oshiRing';
import { ALL_SITES, BUBBLE, MOVE, MY_SITE, NEPTUNE_GENRES, OSHI_RING_R, OSHI_SITES, PIECES_AT, SHELF, hasDoor, stageOfWorks, siteById } from './config';
import { PLANETS } from '@/lib/planet/planets';
import { groundHeight, siteAt, dipOf, bendDrop } from './terrain';
import { aroundCapacity, placeAround } from './around';
import { particleAt } from './sea';
import { createSwim, goalOf as goal, leave, setTarget, stepSwim } from './ride';
import { neptuneSettings, tierOf } from './tier';
import { fakeSource } from './fakeFeed';
import { REGISTRY } from '@/lib/planet/registry';
import { BEND } from '@/components/meadow/look';

describe('neptune config', () => {
  it('8 genres in a fixed order equal PLANETS.neptune.oshiWords', () => { expect(NEPTUNE_GENRES.map((g) => g.word)).toEqual([...(PLANETS.neptune.oshiWords ?? [])]); expect(new Set(NEPTUNE_GENRES.map((g) => g.hex)).size).toBe(8); });
  it('9 sites: My Bubble in the middle and a ring of 8 at radius 30 with a gate to the south', () => {
    expect(ALL_SITES).toHaveLength(9); expect(OSHI_SITES).toHaveLength(8);
    for (const s of OSHI_SITES) expect(Math.hypot(s.cx, s.cz)).toBeCloseTo(OSHI_RING_R, 5);
    expect(isEvenOshiRing(OSHI_SITES)).toBe(true); expect(OSHI_RING_R / BUBBLE.height).toBeGreaterThanOrEqual(2.8); // the owner's layout rule: even ring, not tighter than 2.8 x the centre building
    expect(OSHI_SITES.every((o) => Math.abs(o.cx) > 5 || o.cz < 0)).toBe(true); // a gate: no bubble on the south lane (x about 0, z > 0)
    expect(siteById('my')).toBe(MY_SITE);
  });
  it('growth: thresholds 1-3-6-11-20-33-55-88, additive, door from stage 2', () => {
    expect([0, 1, 2, 3, 5, 6, 11, 20, 33, 55, 88, 200].map(stageOfWorks)).toEqual([0, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 8]);
    for (let i = 1; i < PIECES_AT.length; i++) expect(PIECES_AT[i].slice(0, PIECES_AT[i - 1].length)).toEqual(PIECES_AT[i - 1]);
    expect(PIECES_AT[8]).toHaveLength(9); expect(hasDoor(0)).toBe(true); expect(hasDoor(2)).toBe(true); expect(SHELF.cols * SHELF.rows).toBe(SHELF.cap);
  });
  it('registry: closed, own scene, area off, the whale ride form', () => { expect(REGISTRY.neptune).toMatchObject({ available: false, scene: 'neptune', server: 'closed', ride: 'whale' }); });
});
describe('neptune terrain and globe', () => {
  it('floors are flat, the rim is zero, hollows only dip', () => {
    expect(groundHeight(0, 0)).toBeCloseTo(-MY_SITE.depth, 5); expect(dipOf(MY_SITE, MY_SITE.R)).toBe(0);
    for (let x = -120; x <= 120; x += 7) for (let z = -120; z <= 120; z += 7) expect(Math.abs(groundHeight(x, z))).toBeLessThan(MY_SITE.depth + 0.5);
    expect(siteAt(1, 1)?.id).toBe('my'); expect(siteAt(200, 200)).toBeNull();
  });
  it('the shared globe bend drops with the square of the distance from the focus and matches the shader helper', () => {
    expect(bendDrop(0.0035, 10, 0, 0, 0)).toBeCloseTo(-0.35, 6);
    BEND.uFocus.value.set(3, 4); expect(bendDrop(BEND.uBend.value, 13, 4, 3, 4)).toBeCloseTo(-BEND.uBend.value * 100, 9);
  });
});
describe('neptune around, sea, swim', () => {
  it('capsules fill the inner ring first, cap respected, calm mode is static', () => {
    const g = fakeSource();
    return g.around(30).then((games) => {
      expect(aroundCapacity()).toBe(10); const a = placeAround(games, 3, 14); expect(a).toHaveLength(10); expect(Math.hypot(a[0].x, a[0].z)).toBeCloseTo(10.5, 5);
      expect(placeAround(games, 3, 6)).toHaveLength(6); expect(games.some((x) => x.mine)).toBe(true); expect(games.some((x) => !x.mine)).toBe(true); expect(new Set(games.map((x) => x.genre)).size).toBeGreaterThan(5); const c1 = placeAround(games, 1, 12, true), c2 = placeAround(games, 99, 12, true); expect(c1.map((f) => [f.x, f.y])).toEqual(c2.map((f) => [f.x, f.y]));
    });
  });
  it('bubbles rise, sea-snow sinks, both stay in the box and are deterministic', () => {
    const a = particleAt(5, 0, 0, 0, 'bubble'), b = particleAt(5, 2, 0, 0, 'bubble'); expect(b[1] - a[1]).toBeGreaterThan(0.5);
    const s0 = particleAt(7, 0, 0, 0, 'snow'), s1 = particleAt(7, 2, 0, 0, 'snow'); expect(s1[1]).toBeLessThan(s0[1]);
    expect(particleAt(5, 0, 0, 0, 'bubble')).toEqual(a);
  });
  it('swim: a tap steers, the rim catches the Bati and docks it, leave gives a cooldown', () => {
    const r = createSwim(0, 40, Math.PI); const s = OSHI_SITES[0];
    r.x = s.cx; r.z = s.cz + s.R + 6; r.heading = Math.PI; setTarget(r, s.cx, s.cz);
    for (let i = 0; i < 60 * 25 && r.mode !== 'dock'; i++) stepSwim(r, 1 / 60, { stage: 8 });
    expect(r.mode).toBe('dock'); expect(r.site).toBe(s.id); const g = goal(s, 8)!; expect(Math.hypot(r.x - g.x, r.z - g.z)).toBeLessThan(0.4);
    leave(r); expect(r.mode).toBe('swim'); expect(r.cool).toBeGreaterThan(0); stepSwim(r, 1 / 60, { stage: 8 }); expect(r.mode).toBe('swim');
  });
  it('My Bubble has the door stand at every growth stage', () => { expect(goal(MY_SITE, 0)).toEqual({ x: 0, z: BUBBLE.doorStand.z }); expect(goal(MY_SITE, 2)).toEqual({ x: 0, z: BUBBLE.doorStand.z }); });
  it('turn rate is capped', () => { const r = createSwim(0, 0, 0); setTarget(r, -50, -1); stepSwim(r, 0.5, { stage: 8 }); expect(Math.abs(r.yawRate)).toBeLessThanOrEqual(MOVE.turnRate + 1e-6); });
  it('tiers: light mode low, small device mid, forced by ?tier', () => {
    expect(tierOf({ search: '?tier=low' })).toBe('low'); expect(tierOf({ cores: 4 })).toBe('mid'); expect(tierOf({ cores: 8, deviceMemory: 8 })).toBe('high'); expect(neptuneSettings('low').capsules).toBeLessThan(neptuneSettings('high').capsules);
  });
  it('the fake feed keeps a game once', async () => { const f = fakeSource(); await f.keep('a'); await f.keep('a'); expect(f.kept).toEqual(['a']); expect((await f.shelf('race', 20)).length).toBe(8); expect(await fakeSource({ empty: true }).around(5)).toEqual([]); });
});

import { emptyInput, KEY_OF_CODE, messageOf, press, shellTurn, stepOpen, ease, OPEN_SEC } from './shellInput';
describe('neptune seashell console input and animation', () => {
  it('keys map like the game harness (arrows / WASD / Space / Enter) and A / B press sets tapped once', () => {
    expect(KEY_OF_CODE.ArrowLeft).toBe('left'); expect(KEY_OF_CODE.KeyD).toBe('right'); expect(KEY_OF_CODE.Space).toBe('a'); expect(KEY_OF_CODE.Enter).toBe('a');
    const s = emptyInput(); press(s, 'left', true); press(s, 'a', true); expect(s.left && s.action && s.tapped).toBe(true); s.tapped = false; press(s, 'a', true); expect(s.tapped).toBe(false); press(s, 'a', false); press(s, 'left', false); expect(s.action || s.left).toBe(false);
  });
  it('the message into the sandbox carries the harness fields; B counts as action', () => { const s = emptyInput(); press(s, 'b', true); expect(messageOf(s)).toEqual({ obolo: 'input', left: false, right: false, up: false, down: false, action: true, tapped: true }); });
  it('the shell turns a quarter on wide screens only', () => { expect(shellTurn(390, 844)).toBe(0); expect(shellTurn(820, 1180)).toBe(0); expect(shellTurn(1180, 820)).toBe(1); expect(shellTurn(844, 390)).toBe(1); });
  it('open / close takes OPEN_SEC, is clamped, and a reduced-motion cut is instant', () => {
    let t = 0; for (let i = 0; i < 60; i++) t = stepOpen(t, true, 1 / 60, false); expect(t).toBe(1); expect(stepOpen(0.5, false, 10, false)).toBe(0); expect(stepOpen(0, true, 0.01, true)).toBe(1); expect(ease(0)).toBe(0); expect(ease(1)).toBe(1);
  });
});

import { splitTriangles, splitByPieces, lidAngle, SHELL_SPLIT } from './shellSplit';
describe('neptune shell model split', () => {
  it('every triangle goes to exactly one of lid / base, by its centroid against the hinge plane', () => {
    // a low triangle at the front (base) and a high one at the back (lid)
    const pos = new Float32Array([0, 0, 0.5, 1, 0, 0.5, 0, 0.1, 0.5, 0, 1.2, -0.6, 1, 1.2, -0.6, 0, 1.3, -0.6]); const uv = new Float32Array(12).fill(0.5);
    const r = splitTriangles(pos, uv, SHELL_SPLIT); expect(r.base.pos.length).toBe(9); expect(r.lid.pos.length).toBe(9); expect(r.lid.pos[1]).toBeGreaterThan(1); expect(r.lid.uv.length + r.base.uv.length).toBe(12);
  });
  it('the lid angle is 0 closed and the opening angle open, clamped', () => { expect(lidAngle(0)).toBe(0); expect(lidAngle(1)).toBeCloseTo((110 * Math.PI) / 180, 6); expect(lidAngle(5)).toBe(lidAngle(1)); expect(lidAngle(-1)).toBe(0); });
});

describe('neptune shell split by pieces', () => {
  it('two separate bodies go to lid (the one with the higher top) and base, every triangle once', () => {
    const tri = (y: number, x: number) => [x, y, 0, x + 1, y, 0, x, y + 1, 0]; // one triangle
    const pos = new Float32Array([...tri(0, 0), ...[1, 0, 0, 1, 1, 0, 0, 1, 0], ...tri(5, 10), ...[11, 5, 0, 11, 6, 0, 10, 6, 0]]); const uv = new Float32Array(24).fill(0.1);
    const r = splitByPieces(pos, uv); expect(r.lid.pos.length + r.base.pos.length).toBe(pos.length); expect(r.lid.pos.length).toBe(18); expect(Math.min(...Array.from(r.lid.pos).filter((_, i) => i % 3 === 1))).toBeGreaterThanOrEqual(5);
  });
});
