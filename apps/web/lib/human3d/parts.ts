// Human 3D spike (PROFILE-HUMAN-3D.md section 4): procedural hair / beard / covering shells over the fixed human head. Same catalog ids as design/concepts/moon/human-parts/catalog.json
// (recipes in design/concepts/moon/human-parts/3d/human3d.json mirror the numbers here). All shells are built on the HEAD ELLIPSOID of the (contour-warped) model, one merged geometry with vertex colours, one draw.
import * as THREE from 'three';
import { MeshBuf, clamp, smooth, type V3 } from './geom';
import { hexToSrgb, lchToSrgb, CLOTH, HAIR_HEX, type Lch } from './palette';
import { buildHair3d, HAIR3D_IDS, HAIR3D_NEW_IDS, HAIR3D_Q, type Hair3dId } from './hair3d';

/** radial surface map of the unwarped model's head (scripts/profileart/h3d-headmap.mjs): first-hit distance from c over azimuth x elevation */
export type HeadMap = { c: V3; nu: number; nv: number; r: number[] };
export type Head = { c: V3; r: V3; k?: V3; map?: HeadMap };
/** the unwarped model's head ellipsoid (measured on human.glb: x +-0.158, z -0.167..0.170, y 0.70..1.0); (the mochi head = x 1.17, y 1.015, z 1.08) */
export const BASE_HEAD: Head = { c: [0, 0.845, 0], r: [0.158, 0.152, 0.168] };
/** x, y, z scale of the ONE head ('mochi'; the y scale is about the chin). It equals the 2D mochi bake (head radii 234 / 209 px vs 202 / 201 of the unwarped base, hparts-puffy.py HP_CONTOUR=mochi3d). 'raw' = the unwarped model (tooling). The retired round / wide / slim ids are the same head. */
export const CONTOUR_SCALE = { raw: [1, 1, 1], mochi: [1.17, 1.015, 1.08] } as const;
export const contourKey = (c: string | null | undefined): keyof typeof CONTOUR_SCALE => (c === 'raw' ? 'raw' : 'mochi');
export const CHIN_Y = 0.70;
/** the contour warp of a point of the unwarped model (same as loadHuman: weight 0 below y 0.69, 1 above 0.74; the chin stays) */
export const warpPoint = (p: V3, k: readonly [number, number, number]): V3 => { const t = clamp((p[1] - 0.69) / 0.05, 0, 1), w = t * t * (3 - 2 * t); const d: V3 = k[0] === 1 && k[1] === 1 ? [0, 0, 0] : cheekDelta(p); return [p[0] * (1 + (k[0] - 1) * w) + d[0] * k[0], CHIN_Y + (p[1] - CHIN_Y) * (1 + (k[1] - 1) * w) + d[1] * w, p[2] * (1 + (k[2] - 1) * w) + d[2]]; };
/** round 6 'daifuku' cheek morph: a displacement of the RAW model point (before the contour scale): fuller cheeks (out and a little forward, lens areas excluded so the glasses keep their shape) and a shorter chin (the lower face is lifted); UV-stable (only positions move). Shared by the base mesh warp (loadHuman) and the part shells (warpPoint). */
export const CHEEK = { out: 0.017, fwd: 0.010, line: 0.762, sigma: 0.05, chinLift: 0 } as const;
export const cheekDelta = (p: V3): V3 => {
  const ax = Math.abs(p[0]), y = p[1], z = p[2];
  const front = smooth(-0.02, 0.1, z), wy = Math.exp(-(((y - CHEEK.line) / CHEEK.sigma) ** 2)), side = smooth(0.02, 0.085, ax);
  const adx = Math.max(0, ax - 0.0727), dl = Math.hypot(adx, y - 0.822), gl = (1 - smooth(0, 1, (dl - 0.06) / 0.04)) * smooth(0, 1, (z - 0.05) / 0.05), w = front * wy * side * (1 - gl);
  const head = smooth(0.0, 1.0, (y - 0.66) / 0.04) * (1 - smooth(0.745, 0.80, y)); // chin lift weight: the lower face only (y 0.70..0.78), not the neck / robe
  return [Math.sign(p[0]) * CHEEK.out * w, CHEEK.chinLift * head * (1 - 0.5 * gl) * (ax < 0.2 ? 1 : 0), CHEEK.fwd * w];
};
export const headOf = (contour: string | null | undefined, map?: HeadMap): Head => { const k = CONTOUR_SCALE[contourKey(contour)]; return { c: [0, CHIN_Y + (BASE_HEAD.c[1] - CHIN_Y) * k[1], 0], r: [BASE_HEAD.r[0] * k[0], BASE_HEAD.r[1] * k[1], BASE_HEAD.r[2] * k[2]], k: [k[0], k[1], k[2]], map }; };
/** hair ids that exist in the 2D catalog (parity test); round 7 builds twintails / buzz / undercut / fade in 3D too */
export const HAIR_IDS = ['short', 'pixie', 'wavy', 'bob', 'long', 'ponytail', 'twintails', 'buzz', 'undercut', 'fade', 'curls', 'bun'] as const;
/** every 3D hair id (2D catalog ids + the 3D-only round 7 styles, see hair3d.ts HAIR3D_META) */
export const HAIR_IDS_ALL = [...HAIR_IDS, ...HAIR3D_NEW_IDS] as const; export type HairId = (typeof HAIR_IDS_ALL)[number];
export const BEARD_IDS = ['full', 'goatee', 'stubble', 'moustache'] as const; export type BeardId = (typeof BEARD_IDS)[number];
export const COVER_IDS = ['hijab', 'turban'] as const; export type CoverId = (typeof COVER_IDS)[number];
/** radial factor of the shell at the crown / sides per style = the ear root is pushed out by it (catalog crown idea) */
export const HAIR_Q: Record<HairId, number> = { ...HAIR3D_Q, curls: 1.4, bun: 1.07 };
export const COVER_Q: Record<CoverId, number> = { hijab: 1.1, turban: 1.13 };
export const D2R = Math.PI / 180;
/** point of the (scaled) head ellipsoid at azimuth th (0 = +z front, + toward +x) and elevation ph */
export const ep = (h: Head, th: number, ph: number, s = 1): V3 => {
  if (h.map && h.k) { // the REAL surface of the model along this ray, warped by the contour, scaled about the head centre
    const m = h.map, fu = (((th / (Math.PI * 2)) % 1) + 1) % 1 * m.nu, fv = clamp((ph / Math.PI + 0.5) * (m.nv - 1), 0, m.nv - 1), i0 = Math.floor(fu) % m.nu, i1 = (i0 + 1) % m.nu, j0 = Math.min(m.nv - 2, Math.floor(fv)), a = fu - Math.floor(fu), b = fv - j0;
    const R = (m.r[j0 * m.nu + i0] * (1 - a) + m.r[j0 * m.nu + i1] * a) * (1 - b) + (m.r[(j0 + 1) * m.nu + i0] * (1 - a) + m.r[(j0 + 1) * m.nu + i1] * a) * b;
    const d: V3 = [Math.cos(ph) * Math.sin(th), Math.sin(ph), Math.cos(ph) * Math.cos(th)], P = warpPoint([m.c[0] + R * d[0], m.c[1] + R * d[1], m.c[2] + R * d[2]], h.k);
    return [h.c[0] + s * (P[0] - h.c[0]), h.c[1] + s * (P[1] - h.c[1]), h.c[2] + s * (P[2] - h.c[2])];
  }
  return [h.c[0] + s * h.r[0] * Math.cos(ph) * Math.sin(th), h.c[1] + s * h.r[1] * Math.sin(ph), h.c[2] + s * h.r[2] * Math.cos(ph) * Math.cos(th)];
};
type Col = (th: number, ph: number, t: number) => [number, number, number];
/** painted-hair shading: lighter on top, darker low, soft strand bands */
const hairShade = (base: [number, number, number], bands = 22): Col => (th, ph, t) => { const k = 0.92 + 0.06 * Math.sin(th * bands + ph * 3) + 0.04 * Math.sin(th * bands * 0.37 + 1.3) + 0.1 * smooth(-0.2, 1.2, ph) - 0.06 * (1 - t), a = 0.07 * (k - 0.92); /* multiplicative + a small additive part so black hair still shows its strands */ return [clamp(base[0] * k + a, 0, 1), clamp(base[1] * k + a, 0, 1), clamp(base[2] * k + a, 0, 1)]; };
const wrapDeg = (a: number) => ((a + 540) % 360) - 180;

/** cap over the cranium: from a hairline elevation phi0(th) up to the crown; s = radial scale; rim ramps to the skin so there is no gap */
function cap(b: MeshBuf, h: Head, o: { s: number; phi0: (th: number) => number; nu?: number; nv?: number; bump?: (th: number, ph: number) => number; skip?: (th: number, ph: number) => boolean; col: Col; ramp?: number; th0?: number; th1?: number }) {
  const nu = o.nu ?? 40, nv = o.nv ?? 10, th0 = o.th0 ?? 0, th1 = o.th1 ?? Math.PI * 2, ramp = o.ramp ?? 0.22;
  b.grid(nu, nv, (u, v) => {
    const th = th0 + u * (th1 - th0), p0 = o.phi0(th), ph = p0 + v * (Math.PI / 2 - p0);
    if (o.skip?.(th, ph)) return null;
    const s = 1.03 + (o.s - 1.03) * smooth(0, ramp, v) + (o.bump ? o.bump(th, ph) : 0), p = ep(h, th, ph, s), c = o.col(th, ph, v); return [p[0], p[1], p[2], c[0], c[1], c[2]];
  });
}
/** curtain of hair behind the head (long / bob): half cylinder around the back from head height down to yBottom */
function curtain(b: MeshBuf, h: Head, o: { yBottom: number; widen: number; back: number; thA: number; col: Col; hem?: (th: number) => number }) {
  const nu = 28, nv = 7, yTop = h.c[1] + h.r[1] * 0.30;
  b.grid(nu, nv, (u, v) => {
    const th = Math.PI + (u - 0.5) * 2 * o.thA * D2R, y0 = yTop, y1 = o.yBottom + (o.hem ? o.hem(th) : 0), y = y0 + (y1 - y0) * v;
    const k = 1.09 + o.widen * v * v, rx = h.r[0] * k, rz = h.r[2] * k + o.back * v; const c = o.col(th, -0.3, v);
    return [h.c[0] + rx * Math.sin(th), y, h.c[2] + rz * Math.cos(th), c[0], c[1], c[2]];
  });
}
export type PartSpec = { hair: { id: HairId; c: number } | null; beard: { id: BeardId; c: number | 'same' } | null; cover: { id: CoverId; c: number | 'robe' } | null };

export function buildHairBeardCover(h: Head, spec: PartSpec, robe: Lch, skin?: Lch): { geom: THREE.BufferGeometry | null; tris: number; crownQ: number } {
  const b = new MeshBuf(); let crownQ = 1;
  const hairRGB = spec.hair ? hexToSrgb(HAIR_HEX[spec.hair.c]) : null;
  const clothRGB = spec.cover ? (spec.cover.c === 'robe' ? lchToSrgb(robe) : lchToSrgb(CLOTH[spec.cover.c])) : null;
  const hidden = !!spec.cover; // hijab / turban hide the hair (catalog hidesHair)
  // ---- hair
  if (spec.hair && hairRGB && !hidden) {
    const col = hairShade(hairRGB); crownQ = HAIR_Q[spec.hair.id];
    const front = (th: number) => 1 - smooth(0.3, 1.1, Math.abs(wrapDeg(th / D2R) * D2R)); // 1 at the front, 0 at the sides / back
    const tie: [number, number, number] = [0.88, 0.5, 0.6]; const hid = spec.hair.id;
    if ((HAIR3D_IDS as readonly string[]).includes(hid)) buildHair3d(b, h, hid as Hair3dId, hairRGB, tie);
    else switch (hid) {
      case 'curls': cap(b, h, { s: 1.36, col: hairShade(hairRGB, 40), nu: 72, nv: 10, phi0: (th) => (24 - 40 * (1 - front(th)) * smooth(0.5, 2.2, Math.abs(wrapDeg(th / D2R) * D2R))) * D2R, bump: (th, ph) => 0.03 * Math.sin(th * 13) * Math.sin(ph * 11 + 1) + 0.015 * Math.sin(th * 29 + ph * 7), ramp: 0.12 }); break;
      case 'bun': cap(b, h, { s: 1.07, col, nu: 72, nv: 7, phi0: (th) => (10 + 22 * front(th)) * D2R }); b.ball([0, h.c[1] + h.r[1] * 1.0 + 0.03, -h.r[2] * 0.25], [0.062, 0.055, 0.062], (n) => { const k = 0.86 + 0.14 * n[1] + 0.07 * Math.sin(n[0] * 8 + n[2] * 5); return [clamp(hairRGB[0] * k, 0, 1), clamp(hairRGB[1] * k, 0, 1), clamp(hairRGB[2] * k, 0, 1)]; }, 14, 10); break;
    }
  }
  // ---- beard (colour = hair colour or its own)
  if (spec.beard) {
    const bc = spec.beard.c === 'same' ? (spec.hair ? spec.hair.c : 1) : spec.beard.c, rgb = hexToSrgb(HAIR_HEX[bc]); const col = hairShade(rgb, 30); const skinRGB = skin ? lchToSrgb(skin) : ([0.8, 0.62, 0.5] as [number, number, number]);
    // jaw band: one connected U-shaped strip, the elevation range of each column follows a smooth top / bottom curve (smooth edges, no stair steps); the mouth window is the gap between the lip line and the chin patch (top = -45 for |azimuth| < 22)
    const jaw = (o: { lim: number; nu: number; nv: number; top: (thd: number) => number; bot: (thd: number) => number; s: number; col: Col }) => b.grid(o.nu, o.nv, (u, v) => { const thd = (u - 0.5) * 2 * o.lim, t = o.top(thd), bo = o.bot(thd), phd = t + (bo - t) * v, a = Math.abs(thd) / o.lim, th = thd * D2R, ph = phd * D2R, p = ep(h, th, ph, o.s - 0.03 * smooth(0.7, 1, a)), c = o.col(th, ph, v); return [p[0], p[1], p[2], c[0], c[1], c[2]]; });
    const jtop = (thd: number, cheek: number) => { const ta = Math.abs(thd), a = ta / 96; return (ta < 22 ? -40 : -40 + (cheek + 40) * smooth(22, 36, ta)) + 20 * smooth(0.5, 0.97, a); };
    if (spec.beard.id === 'full') {
      jaw({ lim: 96, nu: 56, nv: 7, top: (thd) => jtop(thd, -34), bot: (thd) => -76 + 26 * smooth(0.4, 1, Math.abs(thd) / 96), s: 1.05, col });
    } else if (spec.beard.id === 'stubble') {
      // a thin shadow on the jaw: the hair colour mixed 45 % into the skin colour, the full beard's footprint a little lower on the cheeks
      const sc: Col = (th, ph, v) => { const c = col(th, ph, v); return [clamp(skinRGB[0] * 0.55 + c[0] * 0.45 - 0.04, 0, 1), clamp(skinRGB[1] * 0.55 + c[1] * 0.45 - 0.04, 0, 1), clamp(skinRGB[2] * 0.55 + c[2] * 0.45 - 0.03, 0, 1)]; };
      jaw({ lim: 96, nu: 56, nv: 6, top: (thd) => jtop(thd, -37) - 1, bot: (thd) => -72 + 24 * smooth(0.4, 1, Math.abs(thd) / 96), s: 1.014, col: sc });
    } else if (spec.beard.id === 'moustache') {
      // a soft bar above the mouth: thickest in the middle, ends curl down and thin out
      b.grid(24, 4, (u, v) => { const x = (u - 0.5) * 2, t = 1 - 0.7 * Math.abs(x) ** 1.3, th = x * 21 * D2R, top = -24.5 - 3.5 * x * x, ph = (top - v * 6 * t - 2 * x * x * v) * D2R, s = 1.05 + 0.03 * Math.sin(v * Math.PI) * t, p = ep(h, th, ph, s), c = col(th, ph, v); return [p[0], p[1], p[2], c[0], c[1], c[2]]; });
    } else {
      b.grid(14, 6, (u, v) => { const th = (u - 0.5) * 34 * D2R, ph = (-44 - 34 * v) * D2R; const s = 1.05 + 0.045 * Math.sin(v * Math.PI) * (1 - Math.abs(u - 0.5) * 1.5), p = ep(h, th, ph, s), c = col(th, ph, v); return [p[0], p[1], p[2], c[0], c[1], c[2]]; });
    }
  }
  // ---- covering
  if (spec.cover && clothRGB) {
    crownQ = COVER_Q[spec.cover.id]; const shade = (k: number): [number, number, number] => [clamp(clothRGB[0] * k, 0, 1), clamp(clothRGB[1] * k, 0, 1), clamp(clothRGB[2] * k, 0, 1)];
    if (spec.cover.id === 'hijab') {
      // head wrap: the whole ellipsoid except an oval face opening, then a short shoulder drape (bell) below the chin
      // head wrap: the whole ellipsoid with an oval face opening (vertices that fall inside the opening are projected onto its edge: a smooth border), then a short shoulder drape below the chin
      const AZ = 60, E0 = -6, EH = 44, EXP = 2.4;
      const col: Col = (th, ph) => shade(0.92 + 0.08 * Math.sin(th * 3 + 1) + 0.07 * Math.sin(ph * 2) * 1);
      b.grid(40, 16, (u, v) => {
        let th = u * Math.PI * 2, ph = (-0.5 + v) * Math.PI; if (ph < -64 * D2R) return null;
        const a = wrapDeg(th / D2R) / AZ, e = (ph / D2R - E0) / EH, q = Math.abs(a) ** EXP + Math.abs(e) ** EXP;
        if (q < 1 && Math.cos(th) > 0) { const k = q > 1e-9 ? q ** (-1 / EXP) : 1e3, a2 = a === 0 && e === 0 ? 1 : a * k, e2 = a === 0 && e === 0 ? 0 : e * k; th = a2 * AZ * D2R; ph = (E0 + e2 * EH) * D2R; }
        const p = ep(h, th, ph, 1.1), c = col(th, ph, v); return [p[0], p[1], p[2], c[0], c[1], c[2]];
      });
      b.grid(24, 5, (u, v) => { const th = u * Math.PI * 2, e = Math.sqrt(v), y = 0.72 - v * 0.115 + 0.008 * Math.sin(th * 5) * v, c = col(th, -1.2, v * 0.5), rx = h.r[0] * 1.05 + (0.2 - h.r[0] * 1.05) * e, rz = h.r[2] * 1.0 + (0.175 - h.r[2] * 1.0) * e; return [rx * Math.sin(th), y, rz * Math.cos(th), c[0], c[1], c[2]]; });
    } else {
      // turban: a thick rolled cap with diagonal wrap bands and a brow roll
      const col: Col = (th, ph, v) => shade(0.88 + 0.12 * Math.sin((th * 2.2 + ph * 7) * 2.2) );
      cap(b, h, { s: 1.13, nu: 48, nv: 12, col, ramp: 0.06, phi0: (th) => (24 - 8 * (1 - Math.max(0, Math.cos(th))) ) * D2R, bump: (th, ph) => 0.018 * Math.sin((th * 2.2 + ph * 7) * 2.2) });
      b.ball([h.r[0] * 0.55, h.c[1] + h.r[1] * 0.95, h.r[2] * 0.4], [0.05, 0.035, 0.05], (n) => shade(0.82 + 0.18 * n[1]), 12, 8);
    }
  }
  if (!b.tris) return { geom: null, tris: 0, crownQ };
  return { geom: b.geometry(), tris: b.tris, crownQ };
}
