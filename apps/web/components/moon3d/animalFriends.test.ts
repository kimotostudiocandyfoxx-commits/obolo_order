import { describe, expect, it, vi, beforeEach } from 'vitest';
import * as THREE from 'three';
import { avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';

// the live animals are stubbed (no GL / no GLB): a figure that "loads" after `loadAfter` frames of drive calls, records its calls and disposal
type Fake = { root: THREE.Group; spec: AvatarSpec; loaded: boolean; calls: { dt: number; speed: number; figH: number; idle: boolean | undefined }[]; disposed: boolean; emotes: string[] };
const made: Fake[] = [];
let loadedFromStart = true;
vi.mock('@/lib/avatar/thumb', () => ({ avatarThumb: vi.fn() }));
vi.mock('./animalHero', () => ({
  HERO_FIG_H: 1.15,
  createAnimalFig: (spec: AvatarSpec) => {
    const f: Fake = { root: new THREE.Group(), spec, loaded: loadedFromStart, calls: [], disposed: false, emotes: [] };
    made.push(f);
    return {
      root: f.root, spec, ready: Promise.resolve(true), loaded: () => f.loaded,
      drive: (dt: number, speed: number, _yaw: number, figH: number, o?: { idle?: boolean }) => { f.calls.push({ dt, speed, figH, idle: o?.idle }); },
      emote: (n: string) => { f.emotes.push(n); return true; }, headTop: (out: THREE.Vector3) => out.set(9, 9, 9), info: () => ({ clip: 'idle', v: 0, omega: 0, tris: 11000, emote: false }), feet: () => null, tris: () => 11000,
      dispose: () => { f.disposed = true; f.root.removeFromParent(); },
    };
  },
}));
const { createAnimalFriends } = await import('./animalFriends');

const spec = (animal: string, colour = 'sky') => avatarSpecOf({ animal, colour, look: 'normal', robe: 'classic' })!;
const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
const specs: Record<string, AvatarSpec> = Object.fromEntries(ids.map((id, i) => [id, spec(['dog', 'cat', 'rabbit', 'sheep', 'wolf', 'deer'][i])]));
const card = async () => ({ tex: new THREE.Texture(), foot: 0.04, frac: 0.8, px: 160 });
const pose = (x: number, d: number, extra = {}) => ({ x, y: 0, z: 0, yaw: 0.5, figH: 1.15, speed: 0, idle: true, d, ...extra });
const tick = async (fr: ReturnType<typeof createAnimalFriends>, ds: number[], dt = 1 / 30, extra: (i: number) => object = () => ({})) => { fr.begin(); ds.forEach((d, i) => fr.put(ids[i], pose(i, d, extra(i)))); fr.end(dt); await Promise.resolve(); };
const scene = () => new THREE.Group();
const sprites = (s: THREE.Group) => s.getObjectByName('animal-friends')!.children.filter((c) => (c as THREE.Sprite).isSprite) as THREE.Sprite[];

beforeEach(() => { made.length = 0; loadedFromStart = true; });

describe('animal friends crowd (live nearest, billboards for the rest)', () => {
  it('only the nearest liveMax are live skinned animals, every other friend is one billboard', async () => {
    const s = scene(); const fr = createAnimalFriends(s, { specOf: (id) => specs[id] ?? null, liveMax: 2, cardOf: card });
    await tick(fr, [9, 3, 5, 1, 7, 4]); await new Promise((r) => setTimeout(r, 0)); await tick(fr, [9, 3, 5, 1, 7, 4]);
    const st = fr.stats();
    expect(st.live).toBe(2); expect(st.sprites).toBe(4);
    expect(made.length).toBe(2); // skeletons are only made for the live ones
    // the nearest are d (1) and b (3): their figures are visible, the rest of the sprites are shown
    const liveSpecs = made.filter((m) => m.root.visible).map((m) => m.spec.animal).sort();
    expect(liveSpecs).toEqual(['cat', 'sheep']);
    expect(sprites(s).filter((p) => p.visible).length).toBe(4);
  });
  it('shares one picture per avatar and bakes it once', async () => {
    const calls: string[] = [];
    const s = scene(); const fr = createAnimalFriends(s, { specOf: () => spec('dog'), liveMax: 0, cardOf: async (sp) => { calls.push(sp.animal); return card(); } });
    await tick(fr, [1, 2, 3]); await new Promise((r) => setTimeout(r, 0)); await tick(fr, [1, 2, 3]);
    expect(calls).toEqual(['dog']); expect(fr.stats().thumbs).toBe(1); expect(sprites(s).length).toBe(3);
  });
  it('a near friend whose model is still loading shows its billboard (no hole, no pop), then the live animal takes over', async () => {
    loadedFromStart = false;
    const s = scene(); const fr = createAnimalFriends(s, { specOf: (id) => specs[id] ?? null, liveMax: 1, cardOf: card });
    await tick(fr, [1]); await new Promise((r) => setTimeout(r, 0)); await tick(fr, [1]);
    expect(sprites(s)[0].visible).toBe(true); expect(made[0].root.visible).toBe(false);
    made[0].loaded = true; await tick(fr, [1]);
    expect(sprites(s)[0].visible).toBe(false); expect(made[0].root.visible).toBe(true);
  });
  it('drives the live animal with the friend\'s ground speed / drawn height / idle hold, and places it unbent at the pose', async () => {
    const s = scene(); const fr = createAnimalFriends(s, { specOf: (id) => specs[id] ?? null, liveMax: 1, cardOf: card });
    fr.begin(); fr.put('a', { x: 2, y: 0.3, z: -4, yaw: 1.2, figH: 0.9, speed: 0.8, idle: false, d: 1 }); fr.end(1 / 30);
    const f = made[0]; expect(f.calls.at(-1)).toEqual({ dt: 1 / 30, speed: 0.8, figH: 0.9, idle: false });
    expect(f.root.position.toArray()).toEqual([2, 0.3, -4]); expect(f.root.rotation.y).toBeCloseTo(1.2); expect(f.root.scale.y).toBeCloseTo(0.9 / 1.15);
  });
  it('a friend not drawn this frame (sunk away / in a chat) is hidden, and the label anchor is the live head or the billboard top', async () => {
    const s = scene(); const fr = createAnimalFriends(s, { specOf: (id) => specs[id] ?? null, liveMax: 1, cardOf: card });
    await tick(fr, [1, 2]); await new Promise((r) => setTimeout(r, 0)); await tick(fr, [1, 2]);
    const out = new THREE.Vector3();
    expect(fr.headTop('a', out)!.toArray()).toEqual([9, 9, 9]); // the live one: the rig's head bone
    expect(fr.headTop('b', out)!.y).toBeCloseTo(1.15 * 1.02); // the billboard: above the figure's top
    await tick(fr, [1]); // b is not put this frame
    expect(fr.headTop('b', out)).toBeNull(); expect(sprites(s).every((p) => !p.visible)).toBe(true);
  });
  it('keeps at most 2 spare skeletons beyond the live ones (the least recently wanted are disposed)', async () => {
    const s = scene(); const fr = createAnimalFriends(s, { specOf: (id) => specs[id] ?? null, liveMax: 1, cardOf: card });
    // each frame a different friend is the nearest: a rotating crowd
    for (let k = 0; k < 6; k++) { const ds = ids.map((_, i) => (i === k ? 1 : 5 + i)); await tick(fr, ds); }
    const alive = made.filter((m) => !m.disposed).length;
    expect(made.length).toBe(6); expect(alive).toBeLessThanOrEqual(3);
  });
  it('a friend without an avatar spec (a legacy mask / face member) is not ours: has() is false and nothing is made', () => {
    const fr = createAnimalFriends(scene(), { specOf: () => null, liveMax: 3, cardOf: card });
    expect(fr.has('x')).toBe(false); fr.begin(); fr.put('x', pose(0, 1)); fr.end(0.03); expect(made.length).toBe(0); expect(fr.stats()).toMatchObject({ live: 0, sprites: 0 });
  });
});
