import { describe, expect, it } from 'vitest';
import { defaultLayout, rotate, swapVariant } from './furnitureLayout';
import { FURN_LAYOUT_EVENT, LAYOUT_KEY, saveLayout } from './furnitureLayout';
import { localLayoutSource } from './furnitureLayoutSource';
import { PLANET_HERO_H, PLANET_SLOTS, entranceFurniture, entranceSolid, planetScale, slotOf, slotPlanets } from './planetFurniture';
import { SOFA_SPOT } from '@/components/showtime/meadowSofa';
import { LANDING_AT } from '@/components/meadow/rocketLanding';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
describe('the entrance furniture of each planet', () => {
  it('Jupiter and Mercury show their Moon piece in the design the member chose; Saturn (asleep) shows nothing; a planet without a slot nothing', () => {
    const l = swapVariant(defaultLayout(), 'jupiter', 1);
    expect(entranceFurniture('jupiter', defaultLayout())?.theme).toBe('plant');
    expect(entranceFurniture('jupiter', l)?.theme).toBe('bonsai');
    expect(entranceFurniture('mercury', swapVariant(defaultLayout(), 'mercury', 1))?.theme).toBe('musicbox');
    expect(entranceFurniture('saturn', defaultLayout())).toBeNull();
    expect(entranceFurniture('saturn', defaultLayout(), () => true)?.theme).toBe('record'); // wakes with its planet
    expect(entranceFurniture('mars', defaultLayout(), () => true)).toBeNull();
    expect(entranceFurniture('moon', defaultLayout())).toBeNull();
  });
  it('the Moon rotation is NOT synced (the planet side has its own fixed orientation)', () => {
    expect(entranceFurniture('jupiter', rotate(defaultLayout(), 'jupiter', 3))?.slot.yaw).toBe(slotOf('jupiter')!.yaw);
  });
  it('same scale as the Moon: FURN_SCALE avatar heights x the planet hero (2.9)', () => { expect(planetScale()).toBeCloseTo(1.25 * PLANET_HERO_H, 9); });
});
describe('the slots keep clear of the fixed things', () => {
  it('left of the entrance (-x, in front of the tree), away from the sofa, the path and the landing rocket', () => {
    for (const p of slotPlanets()) { const s = slotOf(p)!; expect(s.x).toBeLessThan(-2.9); expect(s.z).toBeGreaterThan(2); expect(s.z).toBeLessThan(9.5); }
    const j = slotOf('jupiter')!;
    expect(Math.hypot(j.x - SOFA_SPOT.x, j.z - SOFA_SPOT.z)).toBeGreaterThan(8);
    expect(Math.hypot(j.x - LANDING_AT.x, j.z - LANDING_AT.z)).toBeGreaterThan(LANDING_AT.h * 0.5 + j.r + 1); // the landing rocket (7.2 tall) is 9+ units away
    expect(Math.abs(j.x) - j.r).toBeGreaterThan(1.9); // the path (x 0) is about 3.5 wide // the walk path along x 0 stays free
    expect(entranceSolid('jupiter')).toMatchObject({ x: j.x, z: j.z, r: j.r });
    expect(entranceSolid('moon')).toBeNull();
    expect(PLANET_SLOTS.saturn?.provisional).toBe(true);
  });
});
describe('the layout source (pluggable)', () => {
  it('reads the Moon key; a save in this page and a storage event tell the subscribers', () => {
    // the unit tests run in node: a tiny window / document
    const w = new EventTarget(), d = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    Object.assign(globalThis, { window: w, document: d });
    const kv = mem(), src = localLayoutSource(kv, LAYOUT_KEY);
    expect(src.read()).toEqual(defaultLayout());
    const l = swapVariant(defaultLayout(), 'jupiter', 1);
    saveLayout(kv, l);
    expect(src.read()).toEqual(l);
    let n = 0; const off = src.subscribe(() => { n++; });
    window.dispatchEvent(new CustomEvent(FURN_LAYOUT_EVENT)); window.dispatchEvent(Object.assign(new Event('storage'), { key: LAYOUT_KEY })); window.dispatchEvent(Object.assign(new Event('storage'), { key: 'other' }));
    expect(n).toBe(2);
    off(); window.dispatchEvent(new CustomEvent(FURN_LAYOUT_EVENT)); expect(n).toBe(2);
    Reflect.deleteProperty(globalThis, 'window'); Reflect.deleteProperty(globalThis, 'document');
  });
});
