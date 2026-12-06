import { describe, expect, it } from 'vitest';
import { LAYER_F, LAYER_RIGS, SPECIAL_BOATS, SHIP_DESIGNS, analyseChibi, composeMini, faceVisible, inPoly, layerBoatPath, layerOf, lineY, placeChibi, showsAt, shrinkAlpha, type Alpha, type Rgba } from './index';

/** a chibi alpha: a round head (r) on a body (bw wide, bh tall), optional raised arms */
function chibi(w = 240, h = 300, o: { r?: number; bw?: number; arms?: boolean; wideBottom?: number } = {}): Alpha {
  const r = o.r ?? 80;
  const bw = o.bw ?? 100;
  const a = new Uint8Array(w * h);
  const cx = w / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const head = (x - cx) ** 2 + (y - (r + 10)) ** 2 <= r * r;
      const bodyW = o.wideBottom && y > h * 0.55 ? o.wideBottom : bw;
      const body = y > r * 2 && y < h - 2 && Math.abs(x - cx) <= bodyW / 2;
      const arm = o.arms && y < r && (Math.abs(x - 15) < 10 || Math.abs(x - (w - 15)) < 10);
      if (head || body || arm) a[y * w + x] = 255;
    }
  }
  return { w, h, a };
}

describe('client 2026-12-06 (水星のホーム): the layered minis', () => {
  it('a rig for every player-ship design, its edge inside the frame and x ascending, the booth inside the span', () => {
    expect(Object.keys(LAYER_RIGS).sort()).toEqual(Object.keys(SHIP_DESIGNS).sort());
    for (const r of Object.values(LAYER_RIGS)) {
      for (let i = 1; i < r.edge.length; i++) expect(r.edge[i][0]).toBeGreaterThanOrEqual(r.edge[i - 1][0]);
      expect(r.span[0]).toBeLessThanOrEqual(r.booth[0]);
      expect(r.span[1]).toBeGreaterThanOrEqual(r.booth[1]);
      expect(r.bw).toBeGreaterThan(600);
    }
  });

  it('the occluders’ edge is followed between its points and flat beyond its ends; the DJ shows only above it and outside the in-front pieces', () => {
    const e = [[100, 400], [200, 500]] as const;
    expect(lineY(e, 50)).toBe(400);
    expect(lineY(e, 150)).toBe(450);
    expect(lineY(e, 900)).toBe(500);
    const sq = [[0, 0], [10, 0], [10, 10], [0, 10]] as const;
    expect(inPoly(sq, 5, 5)).toBe(true);
    expect(inPoly(sq, 15, 5)).toBe(false);
    const g04 = LAYER_RIGS.g04;
    expect(showsAt(g04, 480, 200)).toBe(true);
    expect(showsAt(g04, 480, 400)).toBe(false);
    // the green lantern in front on design 04
    expect(showsAt(g04, 680, 400)).toBe(false);
  });

  it('a chibi is measured from its alpha: the head top on the body axis (raised arms do not count), the cut about halfway down', () => {
    const m = analyseChibi(chibi(240, 300, { arms: true }))!;
    expect(m.headTop).toBe(10);
    expect(m.cut).toBeGreaterThan(130);
    expect(m.cut).toBeLessThan(180);
    expect(analyseChibi({ w: 4, h: 4, a: new Uint8Array(16) })).toBeNull();
  });

  it('on every design: the head+chest at the common size, the face clear of every in-front piece, the body at the cut inside the span, the figure inside the frame', () => {
    const al = chibi();
    const m0 = analyseChibi(al)!;
    for (const [d, rig] of Object.entries(LAYER_RIGS)) {
      const { m, p } = placeChibi(rig, al, m0);
      expect(faceVisible(rig, al, m, p.s, p.ox, p.oy), d).toBeGreaterThanOrEqual(0.985);
      expect(p.ox + m.cutL * p.s, d).toBeGreaterThanOrEqual(rig.span[0] - 1);
      expect(p.ox + m.cutR * p.s, d).toBeLessThanOrEqual(rig.span[1] + 1);
      expect(p.oy + m.bbox[1] * p.s, d).toBeGreaterThan(0);
      expect(p.s * (m.cut - m.headTop), d).toBeLessThanOrEqual(LAYER_F * rig.bw + 1);
    }
  });

  it('a body too wide at the cut on a narrow booth moves the cut up rather than shrinking the head to nothing', () => {
    const al = chibi(300, 300, { r: 60, bw: 90, wideBottom: 290 });
    const m0 = analyseChibi(al)!;
    const { m, p } = placeChibi(LAYER_RIGS.g12, al, m0);
    expect(m.cut).toBeLessThanOrEqual(m0.cut);
    expect(p.s * (m0.cut - m0.headTop)).toBeGreaterThan(0.5 * LAYER_F * LAYER_RIGS.g12.bw);
  });

  it("a ship's layer is its design's rig and its own angled boat", () => {
    expect(layerOf('g03-sky')).toEqual({ rig: LAYER_RIGS.g03, boat: layerBoatPath('g03-sky'), special: false });
    expect(layerBoatPath('g03-sky')).toBe('/planets/mercury-ship/lay/boat-g03-sky.webp');
    expect(layerOf('nope-red')).toBeNull();
  });

  it("client 2026-12-06: a character's own one-off boat overrides its ship (イカチョロ's protein shaker), with a rig that places like the others", () => {
    const l = layerOf('g04-sky', 'ika')!;
    expect(l.special).toBe(true);
    expect(l.boat).toBe(SPECIAL_BOATS.ika.boat);
    expect(layerOf('g04-sky', 'kimorin')!.special).toBe(false);
    const al = chibi();
    const { m, p } = placeChibi(l.rig, al, analyseChibi(al)!);
    expect(faceVisible(l.rig, al, m, p.s, p.ox, p.oy)).toBeGreaterThanOrEqual(0.985);
  });

  it('big chibis are measured on a shrunk copy (the same shape)', () => {
    const al = chibi(960, 1200, { r: 320, bw: 400 });
    const { al: small, k } = shrinkAlpha(al, 600);
    expect(k).toBe(2);
    expect(Math.abs(analyseChibi(small)!.headTop * k - analyseChibi(al)!.headTop)).toBeLessThanOrEqual(2);
  });

  it('the composed mini keeps the boat frame, shows the chibi above the edge only, and nothing below it', () => {
    const W = 256;
    const boat: Rgba = { w: W, h: W, data: new Uint8Array(W * W * 4) };
    for (let i = 0; i < W * W; i++) boat.data.set([100, 60, 30, 255], i * 4);
    const al = chibi();
    const im: Rgba = { w: al.w, h: al.h, data: new Uint8Array(al.w * al.h * 4) };
    for (let i = 0; i < al.a.length; i++) im.data.set([250, 230, 200, al.a[i]], i * 4);
    const r = composeMini(boat, im, LAYER_RIGS.g03, '#7fd0ff')!;
    expect([r.out.w, r.out.h]).toEqual([W, W]);
    const px = (x: number, y: number) => Array.from(r.out.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3));
    // the head (above the edge) is the chibi's light colour; under the booth edge the boat stays
    const hx = Math.round(((r.p.ox + r.m.bcx * r.p.s) * W) / 1024);
    const hy = Math.round(((r.p.oy + (r.m.headTop + 40) * r.p.s) * W) / 1024);
    expect(px(hx, hy)[0]).toBeGreaterThan(200);
    const below = Math.round((lineY(LAYER_RIGS.g03.edge, (hx * 1024) / W) * W) / 1024) + 6;
    expect(px(hx, below)[0]).toBeLessThan(120);
  });
});
