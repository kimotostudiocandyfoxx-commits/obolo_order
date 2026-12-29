import { describe, expect, it } from 'vitest';
import { ROT_STEPS, SPOTS } from './itemPlacement';
import { FURNITURE, furnitureOfPlanet, spotOf } from './furniture';
import { LAYOUT_KEY, canPlace, defaultLayout, loadLayout, parseLayout, rotate, saveLayout, setRot, swapVariant, themeOf, tryMove, yawOf, entryOf } from './furnitureLayout';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
describe('rotation in 45 degree steps (the decoration placement rule)', () => {
  it('8 steps, wraps both ways, yaw = spot yaw + 45 degrees x turns', () => {
    let l = defaultLayout();
    for (let i = 0; i < ROT_STEPS; i++) l = rotate(l, 'jupiter');
    expect(entryOf(l, furnitureOfPlanet('jupiter')!).rot).toBe(0);
    l = rotate(defaultLayout(), 'jupiter', -1);
    expect(entryOf(l, furnitureOfPlanet('jupiter')!).rot).toBe(7);
    const f = furnitureOfPlanet('mercury')!;
    expect(yawOf(rotate(defaultLayout(), 'mercury', 2), f) - yawOf(defaultLayout(), f)).toBeCloseTo(Math.PI / 2, 6);
    expect(Math.PI * 2 / ROT_STEPS).toBeCloseTo(Math.PI / 4, 9);
  });
  it('turning one piece never touches another; an unknown planet is ignored', () => {
    const l = rotate(defaultLayout(), 'saturn', 3);
    expect(entryOf(l, furnitureOfPlanet('jupiter')!).rot).toBe(0);
    expect(rotate(l, 'moon')).toBe(l);
    expect(entryOf(setRot(defaultLayout(), 'venus', 13), furnitureOfPlanet('venus')!).rot).toBe(5);
  });
});
describe('swap a design (same planet, same function)', () => {
  it('Jupiter and Mercury have two designs; the rest one', () => {
    expect(furnitureOfPlanet('jupiter')!.variants).toEqual(['plant', 'bonsai']);
    expect(furnitureOfPlanet('mercury')!.variants).toEqual(['jelly', 'musicbox']);
    expect(FURNITURE.filter((f) => f.variants.length > 1)).toHaveLength(2);
    for (const f of FURNITURE) expect(f.variants[0]).toBe(f.theme);
  });
  it('swapping changes the theme only, keeps the rotation, refuses a design that does not exist', () => {
    const f = furnitureOfPlanet('jupiter')!;
    let l = rotate(defaultLayout(), 'jupiter', 2);
    l = swapVariant(l, 'jupiter', 1);
    expect(themeOf(l, f)).toBe('bonsai'); expect(entryOf(l, f).rot).toBe(2);
    expect(swapVariant(l, 'jupiter', 5)).toBe(l); expect(swapVariant(l, 'jupiter', -1)).toBe(l); expect(swapVariant(l, 'saturn', 1)).toBe(l);
    expect(f.kind).toBe('art'); expect(f.planet).toBe('jupiter'); // the function (planet link, kind) is the same whatever the design
  });
});
describe('the rule: a piece stands only on its own planet spot', () => {
  it('every planet is ok on its own spot and refused on every other', () => {
    for (const f of FURNITURE) for (const s of SPOTS) expect(canPlace(f.planet, s.id).ok).toBe(s.id === f.spot);
    expect(canPlace('mercury', spotOf(furnitureOfPlanet('jupiter')!).id)).toEqual({ ok: false, reason: 'wrong-planet' });
    expect(canPlace('jupiter', 's99')).toEqual({ ok: false, reason: 'no-spot' });
    expect(canPlace('moon', 's1')).toEqual({ ok: false, reason: 'no-piece' });
  });
  it('a move to another spot is refused and the layout does not change', () => {
    const l = defaultLayout(), r = tryMove(l, 'mercury', 's1');
    expect(r.check).toEqual({ ok: false, reason: 'wrong-planet' }); expect(r.layout).toBe(l);
    expect(tryMove(l, 'mercury', furnitureOfPlanet('mercury')!.spot).check.ok).toBe(true);
  });
});
describe('persistence', () => {
  it('round trips through a store; a broken value falls back to the default', () => {
    const kv = mem();
    const l = swapVariant(rotate(defaultLayout(), 'jupiter', 3), 'mercury', 1);
    saveLayout(kv, l);
    expect(loadLayout(kv)).toEqual(l);
    kv.setItem(LAYOUT_KEY, '{nope'); expect(loadLayout(kv)).toEqual(defaultLayout());
    expect(loadLayout(null)).toEqual(defaultLayout());
  });
  it('parse fixes bad numbers and unknown designs, drops unknown planets', () => {
    const l = parseLayout({ items: { jupiter: { variant: 9, rot: 11 }, mercury: { variant: 1, rot: -1 }, pluto: { variant: 0, rot: 'x' }, moon: { variant: 1, rot: 1 } } });
    expect(l.items.jupiter).toEqual({ variant: 0, rot: 3 }); expect(l.items.mercury).toEqual({ variant: 1, rot: 7 }); expect(l.items.pluto.rot).toBe(0); expect('moon' in l.items).toBe(false);
  });
});
