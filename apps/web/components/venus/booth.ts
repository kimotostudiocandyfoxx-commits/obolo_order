import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { PIECES_AT, VENUS_GENRES, type GrowthPiece } from '@/lib/venus/config';

/**
 * The DJ booths of Venus, all procedural (¥0): MY HALL's booth that grows in 8 stages (VENUS-DESIGN-V2 section 6, additive) and the 8 small booths of the favourite halls.
 * Everything is baked into vertex-coloured geometry and merged: the grown booth is ONE draw (+ one small textured dial disc), the 8 small booths ONE draw. Matte, no glow, no emoji.
 * Frame: the booth stands on the pedestal centre (0, 0, 0), its front (the desk side) faces +z (the entrance), 1 unit = 1 world unit; the full booth is about 5 wide, 4.6 tall.
 */
export const BOOTH_COLOURS = { cloud: '#fbefe0', cloud2: '#f4dcc4', rose: '#e98f84', roseDk: '#cf6f68', cloth: '#e7b88f', clothDk: '#c98f68', brass: '#d9ad4b', ink: '#6b5a52', dial: '#fff5e4', sky: '#9fc7e6' } as const;
type Part = { g: THREE.BufferGeometry };
const col = (g: THREE.BufferGeometry, hex: string) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const put = (parts: Part[], g: THREE.BufferGeometry, hex: string, x: number, y: number, z: number, o: { sx?: number; sy?: number; sz?: number; ry?: number; rx?: number; rz?: number } = {}) => {
  const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose();
  q.deleteAttribute('uv'); col(q, hex);
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)), new THREE.Vector3(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1));
  q.applyMatrix4(m); parts.push({ g: q });
};
const merge = (parts: Part[]): THREE.BufferGeometry => { const geo = mergeGeometries(parts.map((p) => { const g = p.g; g.deleteAttribute('normal'); g.computeVertexNormals(); return g; }), false)!; geo.computeVertexNormals(); return geo; };
const sphere = (r = 1, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, s = 18) => new THREE.CylinderGeometry(rt, rb, h, s);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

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
/** My Hall's booth at a growth stage 0..8 (every earlier piece stays) */
export function buildBooth(stage: number): Booth {
  const st = Math.max(0, Math.min(8, Math.round(stage))); const have = new Set<GrowthPiece>(PIECES_AT[st]); const C = BOOTH_COLOURS;
  const parts: Part[] = [];
  // the cloud the booth sits on (always): a low puff pile on the pedestal
  put(parts, sphere(1, 16, 10), C.cloud, 0, 0.1, 0, { sx: 3.4, sy: 0.55, sz: 3.0 }); put(parts, sphere(1, 12, 8), C.cloud2, -2.2, 0.05, 0.8, { sx: 1.3, sy: 0.4, sz: 1.2 }); put(parts, sphere(1, 12, 8), C.cloud2, 2.3, 0.05, 0.6, { sx: 1.2, sy: 0.38, sz: 1.1 });
  if (have.has('tier1')) put(parts, cyl(3.9, 4.0, 0.35, 28), C.cloud, 0, -0.05, 0.2);
  if (have.has('tier2')) put(parts, cyl(4.5, 4.6, 0.3, 32), C.cloud2, 0, -0.2, 0.2);
  if (st === 0) { // one tiny tube radio on a cloud puff
    put(parts, box(1.0, 0.7, 0.5), C.rose, 0, 0.95, 0); put(parts, box(0.74, 0.34, 0.06), C.cloth, -0.08, 0.93, 0.27); put(parts, cyl(0.04, 0.04, 0.9, 6), C.brass, 0.32, 1.7, -0.1, { rz: -0.25 }); put(parts, sphere(0.07, 8, 6), C.roseDk, 0.43, 2.1, -0.1);
  }
  if (have.has('desk')) { // a half-round cloud desk open toward the entrance, a mic on a stand
    put(parts, new THREE.CylinderGeometry(2.3, 2.45, 1.05, 24, 1, false, -Math.PI / 2, Math.PI), C.cloud, 0, 0.55, 0.2, { ry: 0 }); put(parts, cyl(2.35, 2.35, 0.12, 24), C.cloud2, 0, 1.1, 0.2, { sz: 1 });
    put(parts, cyl(0.03, 0.03, 1.1, 6), C.ink, -1.45, 1.7, 1.05); put(parts, sphere(0.14, 10, 8), C.ink, -1.45, 2.3, 1.05); put(parts, cyl(0.2, 0.25, 0.06, 10), C.ink, -1.45, 1.17, 1.05);
  }
  if (have.has('deck')) { // the mixing deck, tilted toward the DJ, knobs and sliders
    put(parts, box(1.7, 0.16, 0.95), C.cloth, 0.1, 1.25, 1.0, { rx: -0.22 }); for (let i = 0; i < 4; i++) put(parts, cyl(0.07, 0.07, 0.07, 8), C.brass, -0.5 + i * 0.36, 1.35, 0.8, { rx: -0.22 }); put(parts, box(0.9, 0.04, 0.1), C.roseDk, 0.1, 1.33, 1.12, { rx: -0.22 });
  }
  const speaker = (x: number) => { put(parts, box(1.15, 1.75, 0.95), C.cloth, x, 1.05, -0.15); put(parts, cyl(0.38, 0.38, 0.04, 16), C.clothDk, x, 1.35, 0.35, { rx: Math.PI / 2 }); put(parts, cyl(0.2, 0.2, 0.04, 14), C.clothDk, x, 0.7, 0.35, { rx: Math.PI / 2 }); };
  if (have.has('speaker1')) speaker(-2.0);
  if (have.has('speaker2')) speaker(2.0);
  if (have.has('radioTop')) { // the tube-radio top: rose body, a cloth band, brass knobs; the dial window disc is a separate textured mesh
    put(parts, box(2.5, 1.75, 1.2), C.rose, 0, 2.55, -0.3); put(parts, sphere(1, 14, 8), C.rose, 0, 3.42, -0.3, { sx: 1.25, sy: 0.4, sz: 0.6 }); put(parts, box(2.1, 0.5, 0.06), C.cloth, 0, 2.05, 0.31); put(parts, cyl(0.1, 0.1, 0.1, 10), C.brass, -0.95, 2.62, 0.3, { rx: Math.PI / 2 }); put(parts, cyl(0.1, 0.1, 0.1, 10), C.brass, 0.95, 2.62, 0.3, { rx: Math.PI / 2 });
  }
  const ant = (x: number, h: number, tilt: number) => { put(parts, cyl(0.04, 0.05, h, 6), C.brass, x, 3.4 + h / 2 - 0.1, -0.35, { rz: tilt }); put(parts, sphere(0.1, 8, 6), C.roseDk, x + Math.sin(-tilt) * (h / 2), 3.4 + h - 0.05, -0.35); };
  if (have.has('radioTop')) ant(0.7, 1.9, -0.12);
  if (have.has('antenna2')) { ant(-0.6, 2.6, 0.1); for (const x of [-1.6, 1.6]) { put(parts, cyl(0.05, 0.05, 0.6, 6), C.ink, x, 2.2, 0.5); put(parts, sphere(0.16, 10, 8), C.dial, x, 2.6, 0.5); } } // two matte lamps
  if (have.has('tier1')) for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6 + Math.PI; put(parts, sphere(1, 10, 8), i % 2 ? C.rose : C.cloth, Math.sin(a) * 3.55, 0.2, -Math.cos(a) * 3.55 + 0.2, { sx: 0.55, sy: 0.22, sz: 0.5 }); }
  if (have.has('tier2')) { put(parts, box(1.5, 0.45, 0.1), C.cloth, 0, 0.85, 3.5); for (let i = 0; i < 3; i++) put(parts, sphere(0.07, 8, 6), C.dial, -0.4 + i * 0.4, 0.85, 3.57); for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4 + Math.PI; put(parts, cyl(0.03, 0.04, 1.3, 5), C.brass, Math.sin(a) * 4.3, 0.55, -Math.cos(a) * 4.3 + 0.2); } }
  if (have.has('crown')) { // the grand finish: a crown of antennas with pennants and a big dial ring
    for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4, h = 1.3 + (i % 2) * 0.7; put(parts, cyl(0.035, 0.045, h, 6), C.brass, Math.sin(a) * 1.0, 4.2 + h / 2, -0.35, { rz: -a * 0.25 }); put(parts, sphere(0.09, 8, 6), C.roseDk, Math.sin(a) * 1.0 - a * 0.25 * h * 0.5, 4.2 + h, -0.35); const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.5, -0.16, 0, 0, -0.32, 0], 3)); put(parts, tri, VENUS_GENRES[i + 1].hex, Math.sin(a) * 1.0, 4.2 + h - 0.1, -0.35, { sx: 1 }); }
    put(parts, new THREE.TorusGeometry(1.15, 0.06, 6, 28), C.brass, 0, 2.55, 0.34);
  }
  const geo = merge(parts); const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'booth'; const group = new THREE.Group(); group.add(mesh);
  let dialTex: THREE.CanvasTexture | null = null, dialGeo: THREE.CircleGeometry | null = null, dialMat: THREE.MeshBasicMaterial | null = null;
  if (have.has('radioTop')) { dialTex = dialTexture(-0.5); dialGeo = new THREE.CircleGeometry(0.62, 28); dialMat = new THREE.MeshBasicMaterial({ map: dialTex }); const d = new THREE.Mesh(dialGeo, dialMat); d.name = 'boothDial'; d.position.set(0, 2.62, 0.32); group.add(d); }
  const draws = 1 + (dialMat ? 1 : 0);
  return { group, stage: st, tris: geo.attributes.position.count / 3 + (dialGeo ? 28 : 0), draws, dispose() { geo.dispose(); mat.dispose(); dialTex?.dispose(); dialGeo?.dispose(); dialMat?.dispose(); } };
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
