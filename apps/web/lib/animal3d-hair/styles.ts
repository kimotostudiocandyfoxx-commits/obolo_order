// The stylised kawaii hair styles: a few big soft simple shapes (felt / yarn-like) built from caps (pillow patches on the head ellipsoid), tubes (tails, tufts) and balls (buns).
// Every style is a function of the animal fit: hairline heights follow the sunglasses line (bangs stay above the brow), ear holes follow the ear roots, hanging parts stop at the hood.
import type { AnimalFit } from './fit';
import { type Part, type V3, D2R, sm, clamp, pillow, headPoint, headDir, r0Of, gridPart, tubePart, ballPart } from './geom';

type CapOpts = { hairline: (az: number) => number; k0?: number; thick?: number; rimW?: number; vol?: (az: number, el: number) => number; ears?: boolean; nu?: number; nv?: number; elTop?: number };
/** a thick patch on the head: from the hairline curve (el0(az)) up to the crown. */
export function cap(f: AnimalFit, o: CapOpts): Part {
  const k0 = o.k0 ?? 1.04, thick = o.thick ?? 0.09, rimW = o.rimW ?? 0.34, nu = o.nu ?? 96, nv = o.nv ?? 40; const H = 0.02;
  const earDirs = (o.ears === false ? [] : f.ears).map((e) => ({ d: headDir(e.az * D2R, e.el * D2R), rad: e.rad }));
  return gridPart(nu, nv, true, (u, v) => {
    const az = (u - 0.5) * Math.PI * 2; const e0 = o.hairline(az); const el = e0 + (Math.PI / 2 - e0) * v; // v 0 = hairline, 1 = crown
    const slope = (o.hairline(az + H) - o.hairline(az - H)) / (2 * H) / Math.max(0.35, Math.cos(e0)); // the rim runs steeply where the hairline drops: scale the vertical distance to the true distance to the rim
    let s = clamp(((el - e0) / Math.sqrt(1 + slope * slope)) / rimW); const dr = headDir(az, el); let sa = s;
    for (const e of earDirs) { const d = Math.hypot(dr[0] - e.d[0], dr[1] - e.d[1], dr[2] - e.d[2]); sa = Math.min(sa, 0.35 + (d - e.rad * 0.3) / 0.5); } const vol = o.vol ? o.vol(az, el) : 0; const k = k0 + vol + thick * pillow(s) * (1 + 0.6 * vol / Math.max(0.2, thick * 3));
    return { p: headPoint(f, az, el, k), e: clamp(sa) };
  }, [nv - 1]);
}
const browEl = (f: AnimalFit) => Math.asin(clamp((f.brow - f.c[1]) / f.r[1], -1, 1));
/** hairline: bangs above the brow in front, dropping to the side level beside the face (|az| 34..64 deg), to the back level behind (|az| > 110 deg) */
const hairline = (f: AnimalFit, o: { bang: number; side: number; back: number; slant?: number; wave?: number; waveN?: number; bangCurve?: number; faceAz?: number; scallop?: number; scallopN?: number }) => (az: number) => {
  const a = Math.abs(az) / D2R, fa = o.faceAz ?? 34; const bang = browEl(f) + o.bang * D2R + (o.slant ?? 0) * D2R * (az / (fa * D2R)) - (o.bangCurve ?? 0) * D2R * (1 - Math.cos(az * 2));
  const w1 = sm(fa, fa + 26, a), w2 = sm(105, 150, a); let el = bang + (o.side * D2R - bang) * w1; el += (o.back * D2R - el) * w2;
  if (o.scallop) el -= o.scallop * D2R * (0.5 - 0.5 * Math.cos(az * (o.scallopN ?? 8))) * (1 - w1);
  if (o.wave) el -= o.wave * D2R * (0.5 + 0.5 * Math.cos(az * (o.waveN ?? 6))) * w1;
  return el;
};
const flare = (amt: number, from = 12, to = -36, azFrom = 22, azTo = 58, topVol = 0) => (az: number, el: number) => amt * sm(from * D2R, to * D2R, el) * sm(azFrom * D2R, azTo * D2R, Math.abs(az)) + topVol * sm(35 * D2R, 85 * D2R, el);
const tie = (f: AnimalFit, c: V3, r = 0.26) => ballPart(c, [r * r0Of(f), r * r0Of(f), r * r0Of(f)], { tie: 1 });
const off = (p: V3, r0: number, dx: number, dy: number, dz: number): V3 => [p[0] + dx * r0, p[1] + dy * r0, p[2] + dz * r0];

export type HairStyle = { id: string; name: string; ja: string; build: (f: AnimalFit) => Part[]; clumps?: number };
export const STYLES: HairStyle[] = [
  { id: 'bowl', name: 'Bowl bob + straight bangs', ja: 'ぱっつんボブ', clumps: 15, build: (f) => [cap(f, { hairline: hairline(f, { bang: 6, side: -20, back: -34, bangCurve: 2, scallop: 1.4, scallopN: 9 }), vol: flare(0.11, 12, -34, 24, 60, 0.03), thick: 0.1 })] },
  { id: 'fluffy', name: 'Fluffy short bob', ja: 'ふわふわボブ', clumps: 13, build: (f) => [cap(f, { hairline: hairline(f, { bang: 9, side: -6, back: -24, wave: 4, waveN: 7 }), vol: (az, el) => flare(0.2, 15, -25, 22, 55, 0.07)(az, el) + 0.035 * Math.sin(az * 5 + 1) * sm(80 * D2R, 20 * D2R, Math.abs(el - 0.2)), thick: 0.15, rimW: 0.4 })] },
  { id: 'twin', name: 'Twin tails', ja: 'ツインテール', clumps: 15, build: (f) => { const r = r0Of(f), out: Part[] = [cap(f, { hairline: hairline(f, { bang: 6, side: 8, back: -10, bangCurve: 2 }), vol: flare(0.07, 12, -15, 25, 60, 0.03) })];
    for (const s of [-1, 1]) { const root = headPoint(f, s * 82 * D2R, 30 * D2R, 1.05); const p1 = off(root, r, s * 0.85, 0.05, 0), p2 = off(p1, r, s * 0.35, -0.75, 0.12), p3 = off(p2, r, s * 0.05, -0.75, 0.1), p4 = off(p3, r, -s * 0.3, -0.45, 0.15);
      out.push(tubePart([root, p1, p2, p3, p4], (t) => r * 0.46 * (0.7 + 0.3 * Math.sin(Math.PI * (0.18 + 0.78 * t))) * (1 - 0.2 * t), { roundStart: true })); out.push(tie(f, off(root, r, s * 0.18, 0.03, 0), 0.27)); } return out; } },
  { id: 'pony', name: 'High ponytail', ja: 'ハイポニー', clumps: 15, build: (f) => { const r = r0Of(f); const root = headPoint(f, Math.PI, 58 * D2R, 1.03);
    const pts: V3[] = [root, off(root, r, 0, 0.4, -0.5), off(root, r, 0, 0.35, -1.15), off(root, r, 0, -0.2, -1.5), off(root, r, 0, -0.85, -1.4), off(root, r, 0, -1.3, -1.05)];
    return [cap(f, { hairline: hairline(f, { bang: 7, side: 12, back: 4, slant: 5, bangCurve: 1 }), vol: flare(0.04, 12, -10, 25, 60, 0.03) }), tubePart(pts, (t) => r * 0.46 * (0.55 + 0.45 * Math.sin(Math.PI * (0.15 + 0.8 * t))) * (1 - 0.2 * t), { roundStart: true }), tie(f, off(root, r, 0, 0.05, -0.12), 0.3)]; } },
  { id: 'odango', name: 'Odango buns', ja: 'おだんご', clumps: 15, build: (f) => { const r = r0Of(f); const e = f.ears[1]; const az = (Math.abs(e.az) + 40) * D2R, el = clamp((e.el + 8) * D2R, 0.7, 1.15); const out: Part[] = [cap(f, { hairline: hairline(f, { bang: 6, side: 4, back: -8, bangCurve: 2 }), vol: flare(0.05, 12, -15, 25, 60, 0.03) })];
    for (const s of [-1, 1]) { const c = headPoint(f, s * az, el, 1.28); out.push(ballPart(c, [0.46 * r, 0.42 * r, 0.46 * r])); out.push(tie(f, headPoint(f, s * az, el, 1.08), 0.2)); } return out; } },
  { id: 'wavy', name: 'Wavy medium', ja: 'ゆるウェーブ', clumps: 13, build: (f) => [cap(f, { hairline: hairline(f, { bang: 8, side: -34, back: -46, wave: 9, waveN: 5, slant: 4 }), vol: (az, el) => flare(0.26, 14, -38, 22, 55, 0.05)(az, el) + 0.05 * Math.sin(az * 6) * sm(10 * D2R, -30 * D2R, el), thick: 0.14, rimW: 0.4 })] },
  { id: 'sweep', name: 'Side-swept + side tail', ja: 'サイドテール', clumps: 15, build: (f) => { const r = r0Of(f); const s = 1; const root = headPoint(f, s * 88 * D2R, 22 * D2R, 1.05); const p1 = off(root, r, s * 0.7, -0.2, 0.05), p2 = off(p1, r, s * 0.25, -1.0, 0.1), p3 = off(p2, r, -s * 0.1, -1.0, 0.1), p4 = off(p3, r, -s * 0.3, -0.7, 0.15);
    return [cap(f, { hairline: hairline(f, { bang: 12, side: 0, back: -14, slant: 9, bangCurve: 0 }), vol: flare(0.08, 12, -15, 25, 60, 0.03) }), tubePart([root, p1, p2, p3, p4], (t) => r * 0.42 * (0.6 + 0.4 * Math.sin(Math.PI * (0.2 + 0.75 * t))) * (1 - 0.25 * t), { roundStart: true }), tie(f, off(root, r, s * 0.18, 0, 0), 0.26)]; } },
  { id: 'tuft', name: 'Ahoge curl tuft', ja: 'あほ毛', clumps: 2, build: (f) => { const r = r0Of(f); const root = headPoint(f, 0, 82 * D2R, 1.0); const pts: V3[] = [root, off(root, r, 0, 0.35, 0.02), off(root, r, 0.12, 0.75, 0), off(root, r, 0.42, 0.95, 0), off(root, r, 0.7, 0.8, 0), off(root, r, 0.62, 0.5, 0), off(root, r, 0.38, 0.5, 0)];
    return [tubePart(pts, (t) => r * 0.17 * (1 - 0.55 * t), { rings: 36, roundStart: true })]; } },
];
