import { setCurrentPlanet } from '@/lib/planet/current';
import { describe, expect, it } from 'vitest';
import { cockpitGeometry, sofaGeometry, triCount } from './sofaModel';

describe('the placeholder sofa (bean sofa #4)', () => {
  it('stays under 3k triangles, one merged painted geometry', () => {
    const g = sofaGeometry();
    expect(triCount(g)).toBeLessThanOrEqual(3000);
    expect(g.attributes.color).toBeTruthy();
    expect(g.attributes.uv).toBeUndefined();
  });
  it('the seated foreground is light and fits narrow and wide screens', () => {
    for (const a of [390 / 844, 1, 16 / 9]) expect(triCount(cockpitGeometry(a))).toBeLessThanOrEqual(3000);
  });
});

import { POUF_COLS, SOFA_VARIANTS, cockpitVariantGeometry, currentSofaGeometry, poufCockpit, sofaVariantGeometry, sofaVariantOf, poufColOf } from './sofaVariants';
describe('the meadow-style sofa designs (?sofa=a|b|c)', () => {
  it('each stays under 3k triangles (the ink hull doubles the draw, not the budget rule), its seated foreground too', () => {
    for (const v of SOFA_VARIANTS.filter((x) => x !== 'pouf')) {
      expect(triCount(sofaVariantGeometry(v as 'a'))).toBeLessThanOrEqual(3000);
      for (const a of [390 / 844, 820 / 1180, 16 / 9]) expect(triCount(cockpitVariantGeometry(v as 'a', a))).toBeLessThanOrEqual(3000);
    }
  });
  it('?sofa= picks the design, with a default', () => {
    expect(sofaVariantOf('?sofa=b')).toBe('b');
    expect(sofaVariantOf('?sofa=bean')).toBe('bean');
    expect(sofaVariantOf('')).toBe('a');
    expect(sofaVariantOf('?sofa=pouf')).toBe('pouf');
  });
  it('the pouf (default): under 3k triangles with its cushion, five colourways, the seated view light', () => {
    expect(triCount(currentSofaGeometry('pouf'))).toBeLessThanOrEqual(3000);
    expect(Object.keys(POUF_COLS)).toEqual(['a', 'b', 'c', 'd', 'e']);
    for (const c of ['a', 'b', 'c', 'd', 'e'] as const) expect(triCount(poufCockpit(c))).toBeLessThanOrEqual(3000);
    expect(poufColOf('?sofacol=d')).toBe('d');
    expect(poufColOf('?sofacol=z')).toBe('a');
  });
});

import { SEAT_MAX, SEAT_NEAR, seatGeometry, seatSpotOf, seatThemeOf, seatUnder, visibleSeats } from './seat';
import { PLANETS } from '@/lib/planet/planets';
describe('the oshi tree seats', () => {
  const trees = Array.from({ length: 8 }, (_, i) => { const a = ((22.5 + i * 45) * Math.PI) / 180; return { x: Math.cos(a) * 25, z: Math.sin(a) * 25, uid: i + 1 }; });
  const spots = trees.map(seatSpotOf);
  it('a seat stands by its tree on the plaza side, its back to the tree (facing the middle)', () => {
    for (const [i, s] of spots.entries()) {
      const t = trees[i];
      expect(Math.hypot(s.x - t.x, s.z - t.z)).toBeCloseTo(2.5, 5);
      expect(Math.hypot(s.x, s.z)).toBeLessThan(Math.hypot(t.x, t.z));
      // back to its tree: forward (sin yaw, cos yaw) points away from the trunk
      expect(Math.sin(s.yaw) * (s.x - t.x) + Math.cos(s.yaw) * (s.z - t.z)).toBeGreaterThan(0.75 * 2.5);
      // forward leans to the middle; a north-half seat faces it squarely
      expect(Math.sin(s.yaw) * -s.x + Math.cos(s.yaw) * -s.z).toBeGreaterThan(0);
      if (t.z < 0) expect(Math.sin(s.yaw) * -s.x + Math.cos(s.yaw) * -s.z).toBeGreaterThan(0.99 * Math.hypot(s.x, s.z));
    }
  });
  it('a south-half tree (camera side) seats beside its trunk, never behind it (owner 12/19: unseen on approach)', () => {
    for (const [i, s] of spots.entries()) if (trees[i].z > 0) expect(s.z).toBeGreaterThanOrEqual(trees[i].z - 1e-9);
  });
  it('a Mercury islet seat stands on its camera-side flank, never hidden behind the shell', () => {
    setCurrentPlanet('mercury');
    try {
      for (const t of trees) { const s = seatSpotOf(t); expect((s.z - t.z) / Math.hypot(s.x - t.x, s.z - t.z)).toBeGreaterThan(-0.3); }
    } finally {
      setCurrentPlanet('jupiter');
    }
  });
  it('only near seats show, at most two, nearest first', () => {
    expect(visibleSeats(spots, 0, 0)).toHaveLength(0);
    const s0 = spots[0];
    const v = visibleSeats(spots, s0.x + 1, s0.z);
    expect(v.length).toBeGreaterThan(0);
    expect(v.length).toBeLessThanOrEqual(SEAT_MAX);
    expect(v[0].uid).toBe(s0.uid);
    expect(visibleSeats(spots, s0.x + SEAT_NEAR + 0.5, s0.z).some((s) => s.uid === s0.uid)).toBe(false);
    expect(seatUnder(spots, s0.x + 0.5, s0.z)?.uid).toBe(s0.uid);
    expect(seatUnder(spots, s0.x + 3, s0.z)).toBeNull();
  });
  it('is light, and themed through the planet config', () => {
    expect(triCount(seatGeometry())).toBeLessThanOrEqual(1500);
    expect(seatThemeOf(PLANETS.jupiter)).toEqual({ design: 'cloud', tint: null });
    expect(seatThemeOf(PLANETS.mars).tint).toBe(PLANETS.mars.world.groundTint);
  });
});

// owner 12/19: walking into the sofa / a seat never sits; they are solid, and only a deliberate tap on them sits
import { pushOutOf } from '@/lib/meadow/world';
import { SOFA_SOLID } from './meadowSofa';
import { samePiece, seatSolid } from './seat';
describe('solid furniture and deliberate taps', () => {
  it('pushes a point inside the sofa out to its rim, leaves outside points alone', () => {
    const p = pushOutOf(SOFA_SOLID, SOFA_SOLID.x, SOFA_SOLID.z);
    expect(p).not.toBeNull();
    expect(Math.hypot(p!.x - SOFA_SOLID.x, p!.z - SOFA_SOLID.z)).toBeCloseTo(SOFA_SOLID.r, 5);
    expect(pushOutOf(SOFA_SOLID, SOFA_SOLID.x + 4, SOFA_SOLID.z + 4)).toBeNull();
    // along the long side: the capsule covers the sofa's width
    const ax = Math.cos(SOFA_SOLID.yaw), az = -Math.sin(SOFA_SOLID.yaw);
    expect(pushOutOf(SOFA_SOLID, SOFA_SOLID.x + ax * 2.2, SOFA_SOLID.z + az * 2.2)).not.toBeNull();
    const s = seatSolid({ uid: 1, x: 3, z: 4, yaw: 0.5 });
    const q = pushOutOf(s, 3.2, 4.1)!;
    expect(pushOutOf(s, q.x, q.z)).toBeNull();
  });
  it('a tap sits only when the press began on the same piece', () => {
    expect(samePiece({ kind: 'sofa' }, { kind: 'sofa' })).toBe(true);
    expect(samePiece({ kind: 'seat', uid: 2 }, { kind: 'seat', uid: 2 })).toBe(true);
    expect(samePiece({ kind: 'seat', uid: 2 }, { kind: 'seat', uid: 3 })).toBe(false);
    expect(samePiece(null, { kind: 'sofa' })).toBe(false);
  });
});

// Mercury (PlanetConfig.showtime.seat 'shell'): the shell sofa / seat keep the cloud pieces' footprint and stay in budget
import type { BufferGeometry } from 'three';
import { shellSeatGeometry, shellSofaGeometry } from './shellSeat';
import { PLANETS as PL } from '@/lib/planet/planets';
import { seatGeometryFor, sofaGeometryFor } from './seat';
describe('the shell sofa and seat (Mercury)', () => {
  const box = (g: BufferGeometry) => (g.computeBoundingBox(), g.boundingBox!);
  it('fit the cloud footprint and the triangle budget', () => {
    const s = shellSofaGeometry(), t = shellSeatGeometry();
    expect(triCount(s)).toBeLessThanOrEqual(3000);
    expect(triCount(t)).toBeLessThanOrEqual(1500);
    expect(box(s).max.x).toBeLessThanOrEqual(2.4);
    expect(box(s).max.y).toBeLessThanOrEqual(2.6);
    expect(Math.abs(box(s).min.z)).toBeLessThanOrEqual(1.2);
    expect(box(t).max.x).toBeLessThanOrEqual(1.45);
  });
  it('are picked by the planet config', () => {
    expect(triCount(sofaGeometryFor(PL.mercury))).toBe(triCount(shellSofaGeometry()));
    expect(triCount(seatGeometryFor(PL.mercury))).toBe(triCount(shellSeatGeometry()));
    expect(triCount(seatGeometryFor(PL.jupiter))).toBe(triCount(seatGeometry()));
  });
});
describe('the open clam faces out', () => {
  it('the bowl underside faces down, the open valve faces the sitter', () => {
    for (const g of [shellSofaGeometry(), shellSeatGeometry()]) {
      const p = g.attributes.position, n = g.attributes.normal;
      let lo = 0;
      for (let i = 0; i < p.count; i++) if (p.getY(i) < p.getY(lo)) lo = i;
      expect(n.getY(lo)).toBeLessThan(0);
      // the backrest's middle: of the points near x 0 at mid height, the front-most is the nacre side
      let fr = -1;
      for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 0.15 && p.getY(i) > 1.4 && p.getY(i) < 1.7 && p.getZ(i) < -0.4 && (fr < 0 || p.getZ(i) > p.getZ(fr))) fr = i;
      expect(fr).toBeGreaterThanOrEqual(0);
      expect(n.getZ(fr)).toBeGreaterThan(0);
    }
  });
});
import { CLAM_SEAT_BOX, CLAM_SOFA_BOX, fitClam } from './clamModel';
import { BoxGeometry } from 'three';
describe('the modelled clam fits the furniture boxes', () => {
  it('sofa and seat stay inside their footprints', () => {
    const unit = new BoxGeometry(1.09, 1, 1.02).translate(0, 0.5, 0); // the Tripo clam's normalised proportions
    for (const [box, w, d] of [[CLAM_SOFA_BOX, 4.7, 2.2], [CLAM_SEAT_BOX, 2.75, 1.95]] as const) {
      const g = fitClam(unit, box);
      g.computeBoundingBox();
      const b = g.boundingBox!;
      expect(b.max.y).toBeCloseTo(box.h, 3);
      expect(b.max.x - b.min.x).toBeLessThanOrEqual(w);
      expect(b.max.z - b.min.z).toBeLessThanOrEqual(d + 1e-6);
    }
  });
});

// screen-matrix fix 12/19: the seat / sofa is hit only on its own projected box
import { inHull, pieceHit } from './seat';
describe('the furniture hit test', () => {
  it('point in a projected hull', () => {
    const sq = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 5, y: 5 }];
    expect(inHull(sq, 5, 5)).toBe(true);
    expect(inHull(sq, 11, 5)).toBe(false);
  });
  it('a box seen from the front (orthographic stand-in): hit inside, miss beside, depth reported', () => {
    const proj = (x: number, y: number, z: number) => ({ x: x * 10, y: -y * 10 - z * 3, z: 0.5 + z * 0.01 });
    const at = { x: 0, z: 0, yaw: 0 }, box = { hx: 2, hz: 1, top: 2 };
    expect(pieceHit(proj, at, box, 0, -10)).not.toBeNull();
    expect(pieceHit(proj, at, box, 40, -10)).toBeNull();
    expect(pieceHit(proj, at, box, 0, -10)).toBeCloseTo(0.49, 5);
  });
});
