import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PIECES_AT, VENUS_GENRES, type GrowthPiece } from '@/lib/venus/config';

/**
 * The DJ booths of Venus, all procedural (¥0): MY HALL's booth that grows in 8 stages (VENUS-DESIGN-V2 section 6, additive) and the 8 small booths of the favourite halls.
 * Everything is baked into vertex-coloured geometry and merged: the grown booth is ONE draw (+ one small textured dial disc), the 8 small booths ONE draw. Matte, no glow, no emoji.
 * Frame: the booth stands on the pedestal centre (0, 0, 0), its front (the desk side) faces +z (the entrance), 1 unit = 1 world unit; the full booth is about 5 wide, 4.6 tall.
 */
export const BOOTH_COLOURS = { cloud: '#fbefe0', cloud2: '#f4dcc4', rose: '#e98f84', roseDk: '#cf6f68', cloth: '#e7b88f', clothDk: '#c98f68', brass: '#d9ad4b', ink: '#6b5a52', dial: '#fff5e4', sky: '#9fc7e6' } as const;
export type Part = { g: THREE.BufferGeometry };
export const col = (g: THREE.BufferGeometry, hex: string) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const put = (parts: Part[], g: THREE.BufferGeometry, hex: string, x: number, y: number, z: number, o: { sx?: number; sy?: number; sz?: number; ry?: number; rx?: number; rz?: number } = {}) => {
  const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose();
  q.deleteAttribute('uv'); col(q, hex);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  q.applyMatrix4(m); parts.push({ g: q });
};
export const merge = (parts: Part[]): THREE.BufferGeometry => { const geo = mergeGeometries(parts.map((p) => { const g = p.g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; }), false)!; geo.computeVertexNormals(); return geo; };
export const sphere = (r = 1, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
export const cyl = (rt: number, rb: number, h: number, s = 18) => new THREE.CylinderGeometry(rt, rb, h, s);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** the round dial window of the radio top (a small textured disc, 1 draw): cream face, tick marks, a rose needle; no text, no glow */
export function dialTexture(angle = -0.5): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = BOOTH_COLOURS.dial; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#8a6f60'; g.lineWidth = 6; g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4; for (let i = 0; i <= 18; i++) { const a = -Math.PI * 0.85 + (i / 18) * Math.PI * 1.7 - Math.PI / 2; const r1 = i % 3 === 0 ? 84 : 94; g.beginPath(); g.moveTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1); g.lineTo(128 + Math.cos(a) * 108, 128 + Math.sin(a) * 108); g.stroke(); }
  g.strokeStyle = BOOTH_COLOURS.roseDk; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(angle) * 92, 128 - Math.cos(angle) * 92); g.stroke();
  g.fillStyle = BOOTH_COLOURS.brass; g.beginPath(); g.arc(128, 128, 12, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export type Booth = { group: THREE.Group; stage: number; tris: number; draws: number; dispose(): void };
export const MUSH = { pink: '#efb0a8', pinkDk: '#d98f8c', apricot: '#f4c5a2', rose: '#e6aeb8', lilac: '#c8b2e6', sage: '#b9cfb0', stem: '#fbf0e0', gill: '#f0dcc4', spot: '#fff4e6', cocoa: '#8a6a50', pale: '#f3e4d2' } as const;

/** one soft mushroom: a tapering cream stem, a gill disc and a half-ball cap with cream spots (all baked into the shared vertex-coloured mesh) */
export function mushroom(parts: Part[], x: number, z: number, o: { capR: number; capH: number; stemR: number; stemH: number; cap: string; spots?: number; y?: number; seed?: number }): { top: number } {
  const y0 = o.y ?? 0; const topY = y0 + o.stemH + o.capH;
  put(parts, cyl(o.stemR * 0.78, o.stemR, o.stemH, 10), MUSH.stem, x, y0 + o.stemH / 2, z);
  put(parts, cyl(o.capR * 0.96, o.capR * 0.96, 0.07, 16), MUSH.gill, x, y0 + o.stemH, z);
  put(parts, new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2), o.cap, x, y0 + o.stemH, z, { sx: o.capR, sy: o.capH, sz: o.capR });
  const n = o.spots ?? 6; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + (o.seed ?? 0), f = 0.3 + ((k * 37) % 5) * 0.11; const sx = x + Math.cos(a) * f * o.capR, sz = z + Math.sin(a) * f * o.capR; const sy = y0 + o.stemH + o.capH * Math.sqrt(Math.max(0, 1 - f * f)) + 0.015; put(parts, sphere(1, 6, 3), MUSH.spot, sx, sy, sz, { sx: o.capR * 0.17, sy: 0.04, sz: o.capR * 0.17 }); }
  return { top: topY };
}
const turntable = (parts: Part[], x: number, y: number, z: number, ry = 0) => { const C = BOOTH_COLOURS; put(parts, box(1.1, 0.07, 0.95), C.cloth, x, y + 0.035, z, { ry }); put(parts, cyl(0.38, 0.38, 0.04, 20), '#6e5a58', x, y + 0.09, z); put(parts, cyl(0.12, 0.12, 0.05, 12), '#f2b6c2', x, y + 0.115, z); put(parts, cyl(0.016, 0.016, 0.52, 4), C.brass, x + 0.4, y + 0.13, z - 0.12, { rz: 1.35, ry }); put(parts, cyl(0.05, 0.05, 0.06, 8), C.brass, x + 0.46, y + 0.1, z - 0.3); };

/** My Hall's MUSHROOM DJ booth at a growth stage 0..8 (every earlier piece stays; one piece per stage). Frame: pedestal centre = origin, the front (the DJ side) faces +z; the cluster is about 6 wide, 4.3 tall. ONE merged draw. */
export function buildBooth(stage: number): Booth {
  const st = Math.max(0, Math.min(8, Math.round(stage))); const have = new Set<GrowthPiece>(PIECES_AT[st]); const C = BOOTH_COLOURS; const parts: Part[] = [];
  // the cloud the booth sits on (always): a low puff pile on the pedestal
  put(parts, sphere(1, 16, 10), C.cloud, 0, 0.1, 0, { sx: 3.7, sy: 0.5, sz: 3.3 }); put(parts, sphere(1, 12, 8), C.cloud2, -2.5, 0.05, 0.9, { sx: 1.3, sy: 0.4, sz: 1.2 }); put(parts, sphere(1, 12, 8), C.cloud2, 2.6, 0.05, 0.7, { sx: 1.2, sy: 0.38, sz: 1.1 });
  if (have.has('tiny')) mushroom(parts, -1.6, 2.3, { capR: st === 0 ? 0.85 : 0.5, capH: st === 0 ? 0.55 : 0.32, stemR: st === 0 ? 0.32 : 0.2, stemH: st === 0 ? 0.7 : 0.45, cap: MUSH.pink, spots: 4, y: 0.25 });
  // the big pink spotted console mushroom: its wide flat cap is the DJ console
  let consoleTop = 0;
  if (have.has('mainCap')) { consoleTop = mushroom(parts, 0, -0.3, { capR: 2.25, capH: 0.75, stemR: 1.0, stemH: 1.25, cap: MUSH.pink, spots: 9, y: 0.25 }).top; }
  if (have.has('turntables') && consoleTop) { for (const sx of [-0.95, 0.95]) turntable(parts, sx, consoleTop - 0.05, 0.25); put(parts, box(0.8, 0.1, 0.9), C.brass, 0, consoleTop - 0.0, 0.25); for (let i = 0; i < 4; i++) put(parts, cyl(0.06, 0.06, 0.07, 8), C.cloud, -0.27 + i * 0.18, consoleTop + 0.07, 0.05); put(parts, box(0.55, 0.03, 0.08), C.roseDk, 0, consoleTop + 0.06, 0.5); }
  if (have.has('micArm')) { // the apricot mushroom with a turntable and the brass microphone arm reaching over the console
    const m = mushroom(parts, -2.75, 0.5, { capR: 1.3, capH: 0.5, stemR: 0.55, stemH: 0.95, cap: MUSH.apricot, spots: 6, y: 0.25, seed: 0.5 }); turntable(parts, -2.75, m.top - 0.03, 0.55, 0.2);
    put(parts, cyl(0.06, 0.07, 2.2, 8), C.brass, -3.45, m.top + 1.05, -0.35); put(parts, sphere(0.1, 8, 6), C.brass, -3.45, m.top + 2.15, -0.35); put(parts, cyl(0.05, 0.05, 2.0, 8), C.brass, -2.45, m.top + 2.15, -0.35, { rz: Math.PI / 2 }); put(parts, sphere(0.09, 8, 6), C.brass, -1.45, m.top + 2.15, -0.35); put(parts, cyl(0.04, 0.04, 0.5, 6), C.brass, -1.45, m.top + 1.9, -0.35); put(parts, sphere(0.2, 10, 8), MUSH.cocoa, -1.45, m.top + 1.58, -0.35);
  }
  if (have.has('speakerCap')) { // the tall rose speaker mushroom: a round brass-rimmed cloth grille on the cap, a thin antenna beside it
    const m = mushroom(parts, 2.9, -1.0, { capR: 1.35, capH: 0.75, stemR: 0.5, stemH: 1.95, cap: MUSH.rose, spots: 7, y: 0.25, seed: 1.0 }); put(parts, cyl(0.5, 0.5, 0.06, 20), C.cloth, 2.9, m.top - 0.4, -1.0 + 1.2, { rx: Math.PI / 2 }); put(parts, new THREE.TorusGeometry(0.52, 0.06, 6, 22), C.brass, 2.9, m.top - 0.4, -1.0 + 1.24);
  }
  if (have.has('knobCap')) { const m = mushroom(parts, 2.0, 1.75, { capR: 0.95, capH: 0.38, stemR: 0.4, stemH: 0.55, cap: '#f2b5a4', spots: 5, y: 0.25, seed: 2.0 }); for (const k of [-0.28, 0.28]) { put(parts, cyl(0.1, 0.12, 0.12, 10), C.brass, 2.0 + k, m.top + 0.03, 1.75); } }
  if (have.has('lilacCap')) { const m = mushroom(parts, 3.2, 0.95, { capR: 1.2, capH: 0.45, stemR: 0.5, stemH: 0.85, cap: MUSH.lilac, spots: 6, y: 0.25, seed: 0.8 }); turntable(parts, 3.2, m.top - 0.03, 0.95, -0.3); }
  if (have.has('cushions')) { const cs: [number, number, number, string][] = [[-3.6, 1.9, 0.8, MUSH.sage], [-1.0, 3.5, 0.7, MUSH.rose], [1.2, 3.4, 0.9, MUSH.lilac], [3.7, 2.2, 0.75, MUSH.sage], [-3.9, -1.4, 0.9, MUSH.rose], [0.1, -3.0, 1.0, MUSH.lilac], [-2.0, -2.7, 0.8, MUSH.sage], [3.5, -2.6, 0.8, MUSH.pale], [-0.2, 2.9, 0.55, MUSH.pale]]; for (const [cx, cz, r, c] of cs) put(parts, sphere(1, 10, 6), c, cx, 0.3 + r * 0.22, cz, { sx: r, sy: r * 0.5, sz: r * 0.9 }); }
  if (have.has('crown')) { // a brass antenna with a string of tiny pennants down to the mic arm, and a ring of tiny mushrooms
    const top = 0.25 + 1.95 + 0.75; put(parts, cyl(0.04, 0.05, 1.6, 6), C.brass, 2.3, top + 0.85, -1.0, { rz: 0.1 }); put(parts, sphere(0.1, 8, 6), C.roseDk, 2.42, top + 1.62, -1.0);
    for (let k = 0; k < 7; k++) { const t0 = (k + 0.15) / 7, t1 = (k + 0.85) / 7; const at = (t: number) => ({ x: 2.42 + (-1.45 - 2.42) * t, y: top + 1.55 + (3.2 - 1.55 + 0.6) * t - Math.sin(Math.PI * t) * 0.6 }); const p0 = at(t0), p1 = at(t1); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([p0.x, p0.y, -0.8, p1.x, p1.y, -0.8, (p0.x + p1.x) / 2, Math.min(p0.y, p1.y) - 0.3, -0.8], 3)); put(parts, tri, VENUS_GENRES[k % 8].hex, 0, 0, 0); }
    for (let k = 0; k < 6; k++) { const a = Math.PI * 0.15 + k * 0.5 + Math.PI; mushroom(parts, Math.sin(a) * 4.1, -Math.cos(a) * 4.1 + 0.3, { capR: 0.34, capH: 0.22, stemR: 0.12, stemH: 0.3, cap: k % 2 ? MUSH.rose : MUSH.apricot, spots: 3, y: 0.2 }); }
  }
  const geo = merge(parts); const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); const mesh = new THREE.Mesh(geo, mat); mesh.name = 'booth'; const group = new THREE.Group(); group.add(mesh);
  return { group, stage: st, tris: geo.attributes.position.count / 3, draws: 1, dispose() { geo.dispose(); mat.dispose(); } };
}

/**
 * the 8 small booths of the favourite halls in ONE mesh, after the venusH4 sheet: every hall has a DIFFERENT tube-radio body in its genre's colour (box, round, tall, cube, portable with a handle ...), a turntable on top,
 * a cloth band, a dial disc, a telescopic antenna, three brass posts round the front, two little flower planters and a cushion. Positions are the halls' pedestal centres (world).
 */
export function buildSmallBooths(at: readonly { x: number; y: number; z: number; hex: string; face: number }[]): { mesh: THREE.Mesh; tris: number; dispose(): void } {
  const parts: Part[] = []; const C = BOOTH_COLOURS; const leaf = '#8fbf86', bloom = '#fffaf0';
  at.forEach((p, i) => {
    const kind = i % 8; const x = p.x, y = p.y, z = p.z;
    put(parts, sphere(1, 12, 8), C.cloud, x, y + 0.05, z, { sx: 1.9, sy: 0.35, sz: 1.7 });
    // the radio body (a different shape per hall)
    let top = 1.45;
    if (kind === 1) { put(parts, sphere(1, 14, 10), p.hex, x, y + 0.95, z, { sx: 0.8, sy: 0.7, sz: 0.55 }); top = 1.5; }
    else if (kind === 2) { put(parts, box(0.95, 1.9, 0.6), p.hex, x, y + 1.0, z); top = 1.98; }
    else if (kind === 7) { put(parts, box(1.15, 1.15, 0.9), p.hex, x, y + 0.7, z); top = 1.3; }
    else if (kind === 4 || kind === 5) { put(parts, box(1.55, 1.0, 0.65), p.hex, x, y + 0.65, z); put(parts, new THREE.TorusGeometry(0.42, 0.06, 6, 14, Math.PI), C.brass, x, y + 1.15, z); top = 1.2; }
    else { put(parts, box(1.55, 1.05, 0.7), p.hex, x, y + 0.7, z); top = 1.25; }
    put(parts, box(1.1, 0.42, 0.05), C.cloth, x - 0.15, y + 0.55, z + 0.33); put(parts, cyl(0.2, 0.2, 0.05, 14), C.dial, x + 0.42, y + 0.95, z + 0.33, { rx: Math.PI / 2 });
    // the turntable on top: a dark disc with a pink label and a thin arm
    put(parts, box(1.0, 0.08, 0.7), C.cloth, x, y + top + 0.02, z); put(parts, cyl(0.28, 0.28, 0.04, 16), '#6e5a58', x - 0.12, y + top + 0.1, z); put(parts, cyl(0.09, 0.09, 0.05, 10), '#f2b6c2', x - 0.12, y + top + 0.13, z); put(parts, cyl(0.015, 0.015, 0.42, 4), C.brass, x + 0.3, y + top + 0.14, z - 0.05, { rz: 1.4 });
    put(parts, cyl(0.03, 0.04, 1.5, 6), C.brass, x - 0.4, y + top + 0.9, z - 0.15, { rz: 0.12 }); put(parts, sphere(0.08, 8, 6), C.roseDk, x - 0.51, y + top + 1.62, z - 0.15);
    // three brass posts round the front, two flower planters, a cushion
    for (const a of [-0.9, 0, 0.9]) put(parts, cyl(0.07, 0.08, 1.0, 6), C.brass, x + Math.sin(a) * 2.6, y + 0.5, z + Math.cos(a) * 2.6 + 0.2), put(parts, sphere(0.12, 8, 6), C.brass, x + Math.sin(a) * 2.6, y + 1.05, z + Math.cos(a) * 2.6 + 0.2);
    for (const sx of [-1.35, 1.35]) { put(parts, box(0.6, 0.32, 0.45), '#d9b48a', x + sx, y + 0.2, z + 0.5); put(parts, sphere(1, 8, 6), leaf, x + sx, y + 0.55, z + 0.5, { sx: 0.34, sy: 0.26, sz: 0.28 }); for (let k = 0; k < 3; k++) put(parts, sphere(0.06, 6, 5), bloom, x + sx + (k - 1) * 0.16, y + 0.72, z + 0.52 + (k % 2) * 0.06); }
    put(parts, sphere(1, 10, 7), p.hex, x + (kind % 2 ? 0.5 : -0.5), y + 0.22, z + 1.35, { sx: 0.5, sy: 0.2, sz: 0.45 });
  });
  const geo = merge(parts); const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); const mesh = new THREE.Mesh(geo, mat); mesh.name = 'smallBooths';
  return { mesh, tris: geo.attributes.position.count / 3, dispose() { geo.dispose(); mat.dispose(); } };
}
