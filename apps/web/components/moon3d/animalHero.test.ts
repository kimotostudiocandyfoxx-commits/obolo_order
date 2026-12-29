import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

// a stand-in skinned model: the loader is the one place that needs GL / GLB, everything else (WalkDriver, the rig's inputs, emote limits) is the real code
const rig = { v: -1, omega: 0, calls: [] as string[], loco: { v: 0, omega: 0, clip: 'idle' as string, lastPose: { stance: [true, true], reachErr: [0, 0] } }, bones: { footL: new THREE.Bone(), footR: new THREE.Bone(), head: new THREE.Bone() },
  setMoveSpeed(v: number) { this.calls.push(`speed ${v.toFixed(3)}`); this.v = v; }, setTurnRate(w: number) { this.omega = w; }, play(c: string, o?: { speed?: number }) { this.calls.push(`play ${c} ${o?.speed ?? ''}`); } };
let emotes: string[] = [];
vi.mock('@/lib/avatar/load', () => ({
  loadAvatarModel: async (animal: string) => ({ animal, root: new THREE.Group(), rig, triangles: 11000, update: () => {}, emote: (n: string) => { emotes.push(n); }, dispose: () => {} }),
}));
const { createAnimalFig, createAnimalHero, HERO_FIG_H, FORCED_SPEED } = await import('./animalHero');

describe('the unified animal as a figure (Moon hero lane)', () => {
  it('refuses an unknown animal / colour (the world then keeps the kit body) and fox', () => {
    expect(createAnimalFig({ animal: 'dragon', colour: 'sakura' })).toBeNull();
    expect(createAnimalFig({ animal: 'dog', colour: 'nope' })).toBeNull();
    expect(createAnimalFig({ animal: 'fox', colour: 'sakura' })).toBeNull();
    expect(createAnimalFig({ animal: 'dog', colour: 'sakura' })).not.toBeNull();
  });
  it('is invisible until the model is in (no half-built figure), then shows', async () => {
    const f = createAnimalFig({ animal: 'cat', colour: 'sky', look: 'bold', robe: 'ombre' })!;
    expect(f.root.visible).toBe(false); expect(f.loaded()).toBe(false);
    expect(await f.ready).toBe(true); expect(f.root.visible).toBe(true); expect(f.loaded()).toBe(true); expect(f.tris()).toBe(11000);
    expect(f.spec).toMatchObject({ animal: 'cat', colour: 'sky', look: 'bold', robe: 'ombre' });
  });
  it('the rig follows the ground in figure heights per second (walk C\'s WalkDriver): the Moon walk 1.74 u/s over the 1.15 figure = 1.51 heights/s, planted feet', async () => {
    const f = createAnimalFig({ animal: 'dog', colour: 'sakura' })!; await f.ready;
    f.drive(1 / 24, 1.74, Math.PI, HERO_FIG_H);
    expect(rig.v).toBeCloseTo(1.74 / HERO_FIG_H, 3); expect(rig.loco.v).toBeCloseTo(1.74 / HERO_FIG_H, 3); // loco.v is set directly: no second easing = no sliding
    f.drive(1 / 24, 2.67, Math.PI, HERO_FIG_H); expect(rig.v).toBeCloseTo(2.67 / HERO_FIG_H, 3);
    f.drive(1 / 24, 2.67, Math.PI, HERO_FIG_H * 0.5); expect(rig.v).toBeCloseTo(2.67 / (HERO_FIG_H * 0.5), 3); // a figure shrunk by the door walks in its own heights
  });
  it('the yaw rate becomes the rig\'s turn rate; idle (lying on the sofa / a held friend) is 0 whatever the ground does', async () => {
    const f = createAnimalFig({ animal: 'dog', colour: 'sakura' })!; await f.ready;
    f.drive(1 / 24, 0, 0, HERO_FIG_H); f.drive(1 / 24, 0, 0.5, HERO_FIG_H); f.drive(1 / 24, 0, 1.0, HERO_FIG_H);
    expect(rig.omega).toBeGreaterThan(1);
    f.drive(1 / 24, 2, 1.0, HERO_FIG_H, { idle: true }); expect(rig.v).toBe(0); expect(rig.omega).toBe(0);
  });
  it('a forced gait (QA) plays the clip once and keeps it', async () => {
    const f = createAnimalFig({ animal: 'dog', colour: 'sakura' })!; await f.ready; rig.calls.length = 0;
    f.drive(1 / 24, 0, 0, HERO_FIG_H, { forced: 'run' }); f.drive(1 / 24, 0, 0, HERO_FIG_H, { forced: 'run' }); f.drive(1 / 24, 0, 0, HERO_FIG_H, { forced: 'walk' });
    expect(rig.calls.filter((c) => c.startsWith('play'))).toEqual([`play run ${FORCED_SPEED.run}`, `play walk ${FORCED_SPEED.walk}`]);
  });
  it('an emote is accepted once and then ignored while it plays (the rig\'s own sleeve-safe wave, never stacked)', async () => {
    emotes = []; const f = createAnimalFig({ animal: 'dog', colour: 'sakura' })!; await f.ready;
    expect(f.emote('wave')).toBe(true); expect(f.emote('wave')).toBe(false); expect(f.info().emote).toBe(true);
    for (let i = 0; i < 50; i++) f.drive(1 / 24, 0, 0, HERO_FIG_H); // > 1.6 s
    expect(f.emote('nod')).toBe(true); expect(emotes).toEqual(['wave', 'nod']);
  });
  it('as the plaza hero it is an Avatar (root / real) with the figure attached; dispose removes it', async () => {
    const h = createAnimalHero({ animal: 'wolf', colour: 'mint' })!; expect(h.real).toBe(true); expect(h.root).toBe(h.fig.root); await h.ready;
    const p = new THREE.Group(); p.add(h.root); h.dispose(); expect(h.root.parent).toBeNull();
  });
  it('the head anchor sits above the head bone, scaled with the figure', async () => {
    const f = createAnimalFig({ animal: 'dog', colour: 'sakura' })!; await f.ready; rig.bones.head.position.set(0, 0.8, 0); f.root.scale.setScalar(1); f.root.updateMatrixWorld(true);
    const out = f.headTop(new THREE.Vector3()); expect(out.y).toBeGreaterThan(0.8); expect(out.y).toBeCloseTo(0.8 + 0.2 * HERO_FIG_H, 2);
  });
});
