import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { defaultLayout, swapVariant } from '@/lib/moon3d/furnitureLayout';
import type { FurnLayoutSource } from '@/lib/moon3d/furnitureLayoutSource';
import { slotOf } from '@/lib/moon3d/planetFurniture';
import { mountPlanetFurniture } from './planetFurniture';

const fake = (init = defaultLayout()) => { let l = init; const subs = new Set<() => void>(); const src: FurnLayoutSource = { read: () => l, subscribe: (cb) => (subs.add(cb), () => subs.delete(cb)) }; return { src, set: (n: typeof l) => { l = n; subs.forEach((f) => f()); }, subs }; };
const mat = () => new THREE.MeshBasicMaterial({ vertexColors: true });
describe('mountPlanetFurniture', () => {
  it('Jupiter: one mesh at the slot, the Moon design; a swap on the Moon redraws it live; dispose unsubscribes', () => {
    const f = fake(), scene = new THREE.Scene(), m = mountPlanetFurniture({ scene, planet: 'jupiter', material: mat, source: f.src });
    expect(m.theme()).toBe('plant'); expect(m.group.children).toHaveLength(1);
    const s = slotOf('jupiter')!, mesh = m.group.children[0] as THREE.Mesh;
    expect([mesh.position.x, mesh.position.z, mesh.rotation.y]).toEqual([s.x, s.z, s.yaw]);
    const t0 = m.tris(); expect(t0).toBeGreaterThan(100); expect(t0).toBeLessThan(900);
    f.set(swapVariant(defaultLayout(), 'jupiter', 1));
    expect(m.theme()).toBe('bonsai'); expect(m.group.children).toHaveLength(1); // still one mesh = one draw
    f.set(swapVariant(defaultLayout(), 'jupiter', 1)); expect(m.group.children).toHaveLength(1);
    m.dispose(); expect(f.subs.size).toBe(0); expect(scene.children).toHaveLength(0);
  });
  it('drawn at the Moon scale (1.25 x the 2.9 hero): the plant is about as tall as the hero', () => {
    const m = mountPlanetFurniture({ scene: new THREE.Scene(), planet: 'jupiter', material: mat, source: fake().src });
    const b = new THREE.Box3().setFromObject(m.group), h = b.max.y - b.min.y;
    expect(h).toBeGreaterThan(2.2); expect(h).toBeLessThan(3.6);
    expect(b.min.y).toBeGreaterThanOrEqual(-0.05);
  });
  it('Mercury shows its music box after a swap; a sleeping planet (Saturn) or no slot draws nothing', () => {
    const f = fake(swapVariant(defaultLayout(), 'mercury', 1));
    expect(mountPlanetFurniture({ scene: new THREE.Scene(), planet: 'mercury', material: mat, source: f.src }).theme()).toBe('musicbox');
    const sat = mountPlanetFurniture({ scene: new THREE.Scene(), planet: 'saturn', material: mat, source: fake().src });
    expect(sat.theme()).toBeNull(); expect(sat.group.children).toHaveLength(0);
    expect(mountPlanetFurniture({ scene: new THREE.Scene(), planet: 'pluto', material: mat, source: fake().src }).theme()).toBeNull();
  });
});
