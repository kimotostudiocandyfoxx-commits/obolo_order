import { describe, expect, it } from 'vitest';
import { PLANET_IDS, PLANETS } from '@/lib/planet/planets';
import { SPOTS } from './itemPlacement';
import { FURNITURE, FURN_TEXT, STAND_D, canFly, errText, furnitureById, furnitureOfKind, pickerItems, spotOf, standPoint, stateOf, statesOf } from './furniture';

describe('the 8 default furniture pieces', () => {
  it('one piece per planet, one piece per spot, the link fixed', () => {
    expect(FURNITURE).toHaveLength(8);
    expect(new Set(FURNITURE.map((f) => f.planet))).toEqual(new Set(PLANET_IDS));
    expect(new Set(FURNITURE.map((f) => f.spot)).size).toBe(8);
    expect(FURNITURE.map((f) => f.spot)).toEqual(SPOTS.map((s) => s.id));
    for (const f of FURNITURE) expect(f.kind).toBe(PLANETS[f.planet].kind);
    expect(new Set(FURNITURE.map((f) => f.theme)).size).toBe(8);
    for (const f of FURNITURE) expect(f.variants[0]).toBe(f.theme);
  });
  it('the two released planets (Jupiter, Mercury) are awake, the other six sleep', () => {
    const st = statesOf();
    expect(Object.values(st).filter((s) => s === 'active')).toHaveLength(PLANET_IDS.filter((p) => PLANETS[p].available).length);
    expect(st['furn-jupiter']).toBe('active'); expect(st['furn-mercury']).toBe('active'); expect(st['furn-saturn']).toBe('sleeping');
    expect(stateOf(furnitureById('furn-saturn')!, () => true)).toBe('active');
  });
  it('the two awake pieces stand at the two front spots (the first view of a phone)', () => {
    for (const id of ['furn-jupiter', 'furn-mercury']) expect(spotOf(furnitureById(id)!).z).toBeGreaterThan(4);
  });
});

describe('canFly: the item kind decides the piece', () => {
  const art = { id: 'a', kind: 'art', mine: true }, song = { id: 's', kind: 'song', mine: true };
  it('art -> Jupiter, song -> Mercury', () => {
    expect(canFly(art)).toMatchObject({ ok: true, furniture: { planet: 'jupiter' } });
    expect(canFly(song)).toMatchObject({ ok: true, furniture: { planet: 'mercury' } });
  });
  it('only own works; never a posted one; a sleeping planet refuses; an unknown kind has no piece', () => {
    expect(canFly({ ...art, mine: false })).toEqual({ ok: false, reason: 'not-own' });
    expect(canFly({ ...art, posted: true })).toEqual({ ok: false, reason: 'already-posted' });
    expect(canFly({ id: 'v', kind: 'voice', mine: true })).toEqual({ ok: false, reason: 'sleeping' });
    expect(canFly({ id: 'x', kind: 'sticker', mine: true })).toEqual({ ok: false, reason: 'no-furniture' });
    expect(furnitureOfKind('voice')?.planet).toBe('saturn');
  });
  it('the picker lists own, unposted items of the piece kind; a sleeping piece lists nothing', () => {
    const items = [{ id: '1', kind: 'art', mine: true }, { id: '2', kind: 'art', mine: false }, { id: '3', kind: 'art', mine: true, posted: true }, { id: '4', kind: 'song', mine: true }];
    expect(pickerItems(furnitureById('furn-jupiter')!, items).map((i) => i.id)).toEqual(['1']);
    expect(pickerItems(furnitureById('furn-mercury')!, items).map((i) => i.id)).toEqual(['4']);
    expect(pickerItems(furnitureById('furn-saturn')!, [{ id: 'v', kind: 'voice', mine: true }])).toEqual([]);
  });
});

describe('standPoint', () => {
  it('stands 0.95 from the piece on the camera side and faces it', () => {
    const f = furnitureById('furn-jupiter')!, s = spotOf(f), p = standPoint(f, []);
    expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeCloseTo(STAND_D, 5);
    expect(p.z).toBeGreaterThan(s.z);
    expect(Math.hypot(Math.sin(p.yaw) - (s.x - p.x) / STAND_D, Math.cos(p.yaw) - (s.z - p.z) / STAND_D)).toBeLessThan(1e-6);
  });
  it('takes the next side when a circle blocks the first, and always answers', () => {
    const f = furnitureById('furn-mercury')!, first = standPoint(f, []);
    const second = standPoint(f, [{ x: first.x, z: first.z, r: 0.6 }]);
    expect(Math.hypot(second.x - first.x, second.z - first.z)).toBeGreaterThan(0.5);
    expect(standPoint(f, FURNITURE.map(() => ({ x: spotOf(f).x, z: spotOf(f).z, r: 3 })))).toHaveProperty('yaw');
  });
});

describe('words', () => {
  it('minimal Japanese, no emoji, no AI', () => {
    const all = [FURN_TEXT.sleeping, FURN_TEXT.pickerEmpty, FURN_TEXT.done, FURN_TEXT.hint, ...Object.values(FURN_TEXT.err)].join('');
    expect(all).not.toMatch(/AI|\p{Extended_Pictographic}/u);
    expect(errText('ALREADY_POSTED')).toBe(FURN_TEXT.err.ALREADY_POSTED);
    expect(errText('weird')).toBe(FURN_TEXT.err.OTHER);
  });
});

describe('the page flags', () => {
  it('?furn=0 turns the furniture off; ?furnstate overrides the states for previews', async () => {
    const { furnitureOn, statesFromParam } = await import('./furniture');
    expect(furnitureOn(null)).toBe(true); expect(furnitureOn('0')).toBe(false); expect(furnitureOn('1')).toBe(true); // ?place=1 no longer turns it off: one system
    expect(Object.values(statesFromParam('all')).every((s) => s === 'active')).toBe(true);
    expect(Object.values(statesFromParam('none')).every((s) => s === 'sleeping')).toBe(true);
    expect(statesFromParam(null)['furn-saturn']).toBe('sleeping');
  });
});
