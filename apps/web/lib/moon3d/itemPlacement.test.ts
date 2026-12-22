import { describe, expect, it } from 'vitest';
import { ALL_ROCKETS, ITEM_LIMITS, PLACE_BUDGET, SPOTS, SPOT_MAX_RADIUS, VISIBLE, budgetOf, canPlace, emptyDoc, itemPose, itemSolid, parseDoc, placeItem, removeItem, serialize, spotClearance, visibleItems, itemLimitsOk, spotById, placeOn, type CatalogItem, type PlacedItem } from './itemPlacement';
import { DEFAULT_CATALOG } from './placementCatalog';

const cat = DEFAULT_CATALOG;
const pi = (spot: string, item: string, owner = 'me', at = 0, rot = 0): PlacedItem => ({ spot, item, owner, rot, at });

describe('the spots', () => {
  it('are 6 to 8, uniquely named, inside the friends\' band', () => {
    expect(SPOTS.length).toBeGreaterThanOrEqual(6); expect(SPOTS.length).toBeLessThanOrEqual(8);
    expect(new Set(SPOTS.map((s) => s.id)).size).toBe(SPOTS.length);
    for (const s of SPOTS) expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(SPOT_MAX_RADIUS);
  });
  it('keep clear of the sofa ring, the pad, the rocket (3 screen classes x 3 sizes) and the hero\'s lanes, with the largest allowed item on them', () => {
    for (const { cls, size, p } of ALL_ROCKETS) for (const s of SPOTS) {
      const c = spotClearance(s, p, s.r);
      // the default rocket size keeps a real margin; the bigger variants the owner may still pick must at least not touch
      expect(c.gap, `${s.id} vs ${c.by} (${cls} size ${size})`).toBeGreaterThanOrEqual(0.05);
    }
  });
  it('are kept apart from each other', () => {
    for (const a of SPOTS) for (const b of SPOTS) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.r + b.r + 0.3);
  });
  it('face the first-view camera by default', () => { expect(spotById('s6')!.yaw).toBeCloseTo(Math.atan2(0.9 - 1.8, 10.8 - 5.6), 5); });
  it('?place=1 is the only way on', () => { expect(placeOn(null)).toBe(false); expect(placeOn('0')).toBe(false); expect(placeOn('1')).toBe(true); });
});

describe('placing', () => {
  const me = emptyDoc('me');
  it('puts an item on a spot, replaces it on the same spot, removes it', () => {
    const a = placeItem(me, 's1', 'cloud-puff', cat, 1, 5);
    expect(a.check.ok).toBe(true); expect(a.doc.items).toEqual([{ spot: 's1', item: 'cloud-puff', owner: 'me', rot: 1, at: 5 }]);
    const b = placeItem(a.doc, 's1', 'plush-star', cat);
    expect(b.doc.items.map((p) => p.item)).toEqual(['plush-star']);
    expect(removeItem(b.doc, 's1').items).toEqual([]);
    expect(removeItem(b.doc, 's2')).toBe(b.doc);
  });
  it('refuses an unknown spot or item and leaves the doc alone', () => {
    expect(canPlace(me, 'zz', 'cloud-puff', cat)).toEqual({ ok: false, reason: 'no-spot' });
    expect(canPlace(me, 's1', 'nope', cat)).toEqual({ ok: false, reason: 'no-item' });
    expect(placeItem(me, 's1', 'nope', cat).doc).toBe(me);
  });
  it('wraps the turn to 0..3', () => { expect(placeItem(me, 's1', 'stitch-pouf', [{ ...cat[3], id: 'stitch-pouf' }], -1).doc.items[0].rot).toBe(3); });
  it('stops at the per-user quota but still lets a spot be changed', () => {
    let d = me;
    for (const s of SPOTS) d = placeItem(d, s.id, 'cloud-puff', cat).doc;
    expect(d.items.length).toBe(Math.min(SPOTS.length, ITEM_LIMITS.maxPlacedPerUser));
    expect(canPlace(d, 's1', 'plush-star', cat).ok).toBe(true);
  });
  it('refuses an item bigger than the ring and an item over the limits', () => {
    const fat: CatalogItem = { ...cat[0], id: 'fat', footprintR: 0.5, scale: 1.3 };
    expect(canPlace(me, 's1', 'fat', [fat])).toEqual({ ok: false, reason: 'too-big' });
    const heavy: CatalogItem = { ...cat[0], id: 'heavy', tris: 5000 };
    expect(itemLimitsOk(heavy)).toBe(false);
    expect(canPlace(me, 's1', 'heavy', [heavy])).toEqual({ ok: false, reason: 'bad-item' });
    expect(itemLimitsOk({ ...cat[0], texture: { size: 1024, bytes: 1 } })).toBe(false);
    expect(itemLimitsOk({ ...cat[0], texture: { size: 500, bytes: 1 } })).toBe(false);
    expect(itemLimitsOk({ ...cat[0], bytes: ITEM_LIMITS.maxBytes + 1 })).toBe(false);
  });
  it('keeps the whole set inside the placement budget', () => {
    const big: CatalogItem[] = Array.from({ length: 8 }, (_, i) => ({ ...cat[0], id: `b${i}`, tris: 2900, source: 'generated' as const }));
    let d = me;
    const results = SPOTS.map((s, i) => { const r = placeItem(d, s.id, `b${i}`, big); d = r.doc; return r.check; });
    expect(results.some((r) => !r.ok && r.reason === 'budget')).toBe(true);
    expect(budgetOf(d.items, big).tris).toBeLessThanOrEqual(PLACE_BUDGET.tris);
  });
  it('the worst realistic set (the 8 heaviest generated items on the 8 spots; all 10 kinds fit in any 8) is inside the budget', () => {
    const set = cat.filter((c) => c.source === 'generated').sort((a, b) => (b.texture?.size ?? 0) - (a.texture?.size ?? 0) || b.tris - a.tris).slice(0, 8);
    expect(set.length).toBe(8);
    const b = budgetOf(set.map((c) => ({ item: c.id })), cat);
    expect(b.ok).toBe(true); expect(b.draws).toBe(8); expect(b.tris).toBeLessThanOrEqual(PLACE_BUDGET.tris);
    // any 8 of the generated kinds fit the texture and triangle budgets (each <= 2,500 triangles)
    const gen = cat.filter((c) => c.source === 'generated'); expect(gen.length).toBe(10);
    for (let k = 0; k < gen.length; k++) { const eight = gen.filter((_, i) => i !== k && i !== (k + 3) % gen.length); expect(budgetOf(eight.map((c) => ({ item: c.id })), cat).ok).toBe(true); }
    expect(b.textureBytes).toBeCloseTo(set.filter((c) => c.texture).reduce((s, c) => s + (c.texture!.size * c.texture!.size * 4 * 4) / 3, 0), 0);
    expect(b.textureBytes).toBeLessThan(PLACE_BUDGET.textureBytes);
  });
});

describe('what is drawn', () => {
  it('by default only the own items (first release)', () => { expect(VISIBLE.othersMax).toBe(0); expect(visibleItems([pi('s1', 'stitch-pouf', 'a')], 'me', { x: 0, z: 5 })).toEqual([]); });
  const here = { x: 0, z: 5 };
  it('always the own items, one per spot, nearest first', () => {
    const v = visibleItems([pi('s1', 'cloud-puff'), pi('s6', 'plush-star')], 'me', here);
    expect(v.map((p) => p.spot)).toEqual(['s6', 's1']);
  });
  it('limits other people\'s items to the nearest three, never over an own item, one per spot', () => {
    const all = [pi('s1', 'cloud-puff'), pi('s1', 'stitch-pouf', 'a', 9), pi('s2', 'stitch-pouf', 'a'), pi('s3', 'stitch-pouf', 'b'), pi('s4', 'stitch-pouf', 'c'), pi('s5', 'stitch-pouf', 'd'), pi('s6', 'stitch-pouf', 'e'), pi('s6', 'plush-star', 'f', 99)];
    const v = visibleItems(all, 'me', here, { othersMax: 3 });
    expect(v.filter((p) => p.owner === 'me').length).toBe(1);
    const others = v.filter((p) => p.owner !== 'me');
    expect(others.length).toBe(3);
    expect(others.map((p) => p.spot)).toEqual(['s5', 's6', 's2']); // the three nearest to (0,5)
    expect(new Set(v.map((p) => p.spot)).size).toBe(v.length);
    expect(v.find((p) => p.spot === 's6')!.owner).toBe('f'); // the newest friend's item wins a shared spot
  });
  it('culls what is too far and caps the total', () => {
    expect(visibleItems([pi('s3', 'stitch-pouf')], 'me', { x: 0, z: 30 })).toEqual([]);
    const own = SPOTS.map((s) => pi(s.id, 'stitch-pouf'));
    expect(visibleItems(own, 'me', here, { totalMax: 5 }).length).toBe(5);
  });
  it('ignores items on unknown spots', () => { expect(visibleItems([pi('zz', 'stitch-pouf')], 'me', here)).toEqual([]); });
});

describe('persistence', () => {
  it('round-trips', () => {
    let d = emptyDoc('me');
    d = placeItem(d, 's2', 'stitch-pouf', cat, 2, 7).doc; d = placeItem(d, 's1', 'plush-star', cat, 0, 8).doc;
    expect(parseDoc(serialize(d), 'me', cat)).toEqual(d);
  });
  it('survives garbage, wrong versions, unknown items, duplicate spots and hostile numbers', () => {
    for (const raw of [null, '', 'nope', '{}', '[]', '{"v":2,"items":[]}', '{"v":1}', '{"v":1,"items":5}', 'null']) expect(parseDoc(raw, 'me', cat).items).toEqual([]);
    const j = JSON.stringify({ v: 1, items: [{ spot: 's1', item: 'stitch-pouf', rot: 99, at: 'x' }, { spot: 's1', item: 'cloud-puff', rot: 1, at: 1 }, { spot: 'x', item: 'stitch-pouf' }, { spot: 's2', item: 'ghost' }, null, 7, { spot: 's3', item: 'plush-star', rot: NaN }] });
    const d = parseDoc(j, 'me', cat);
    expect(d.items.map((p) => [p.spot, p.item])).toEqual([['s1', 'cloud-puff'], ['s3', 'plush-star']]);
    expect(d.items.every((p) => p.rot >= 0 && p.rot <= 3 && p.owner === 'me')).toBe(true);
  });
  it('never trusts the owner stored in the data', () => {
    const d = parseDoc(JSON.stringify({ v: 1, items: [{ spot: 's1', item: 'stitch-pouf', owner: 'someone-else' }] }), 'me', cat);
    expect(d.items[0].owner).toBe('me');
  });
});

describe('poses and colliders', () => {
  const it0 = cat.find((c) => c.id === 'moon-lantern')!;
  it('stands on the spot, turned by quarter turns', () => {
    const a = itemPose({ spot: 's1', rot: 0 }, it0)!, b = itemPose({ spot: 's1', rot: 1 }, it0)!;
    expect(a.x).toBe(-3.3); expect(a.z).toBe(0.1); expect(b.yaw - a.yaw).toBeCloseTo(Math.PI / 2, 6); expect(a.s).toBe(it0.scale);
    expect(itemPose({ spot: 'nope', rot: 0 }, it0)).toBeNull();
  });
  it('gives a round collider in Jupiter units (footprint + walker), none for a flat item', () => {
    const c = itemSolid({ spot: 's1' }, it0, 0.25, 2.9)!;
    expect(c.x).toBeCloseTo(-3.3 * 2.9, 6); expect(c.half).toBe(0); expect(c.r).toBeCloseTo((it0.footprintR * it0.scale + 0.25) * 2.9, 6);
    expect(itemSolid({ spot: 's1' }, { ...it0, footprintR: 0 }, 0.25, 2.9)).toBeNull();
    expect(itemSolid({ spot: 'nope' }, it0, 0.25, 2.9)).toBeNull();
  });
});
