// SATURN trike: the PROCEDURAL parts (SATURN-DESIGN.md (c) A5): 3 record-disc wheels, the brass scalloped flower horn, the pearl headlamp and the handlebar. The pink jelly body is the only Tripo piece (public/saturn/trike-body.glb).
// Units: the trike BODY is 1.0 long (z); every size here is in those units. One tiny canvas texture (vinyl + iridescent label + two colour swatches), iOS-safe (opaque, no alpha tricks).
// Draw budget: each wheel = 1 draw (edge + hub + both faces in one mesh and one textured material), horn + handlebar + lamp ring + pearl = ONE vertex-coloured mesh (1 draw): 4 draws for the parts.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BRASS = '#dcae58', BRASS_DARK = '#a8762c', BRASS_LIGHT = '#f7e0a0', BRASS_DEEP = '#6b4316', VINYL = '#a07787', GROOVE_LO = 'rgba(96,56,76,0.20)', GROOVE_HI = 'rgba(255,232,242,0.22)', PINK = '#f4a9bf';
/** display-referred colour: the app renders with outputColorSpace = Linear and raw-sRGB textures (the animal material does the same), so colours are NOT converted to linear */
export const disp = (c: THREE.ColorRepresentation) => (typeof c === 'string' ? new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace) : new THREE.Color(c));
/** vertex colours: a flat colour or a function of the vertex index; the geometry is made merge-safe (non-indexed, position + normal + color only) */
const paint = (g0: THREE.BufferGeometry, c: THREE.ColorRepresentation | ((i: number, g: THREE.BufferGeometry) => THREE.Color)) => {
  const g = g0.index ? g0.toNonIndexed() : g0; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3), k = typeof c === 'function' ? null : disp(c);
  for (let i = 0; i < n; i++) { const col = k ?? (c as (i: number, g: THREE.BufferGeometry) => THREE.Color)(i, g); a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};

/** the wheel texture: dark vinyl with fine groove rings, a pastel iridescent label in the middle; two colour swatches in the corners (outside the inscribed disc) that the edge and the hub sample (so a wheel is ONE material). 256 px, opaque. */
export function recordFaceTexture(px = 256): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d')!; const m = px / 2;
  g.fillStyle = VINYL; g.fillRect(0, 0, px, px);
  for (let r = m * 0.6; r < m * 0.98; r += 2.4) { g.strokeStyle = (Math.round(r / 2.4) % 2 ? GROOVE_LO : GROOVE_HI); g.lineWidth = 0.9; g.beginPath(); g.arc(m, m, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 2; i++) { g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 6; g.beginPath(); g.arc(m, m, m * 0.78, i * 3.14 + 0.5, i * 3.14 + 1.2); g.stroke(); } // a soft sheen
  const W = 72; for (let i = 0; i < W; i++) { const a0 = (i / W) * 6.2832, a1 = ((i + 1.2) / W) * 6.2832; const h = (200 + 160 * Math.sin(a0 * 2 + 0.6) + 60 * Math.sin(a0 * 3)) % 360; g.fillStyle = `hsl(${(h + 360) % 360},62%,${82 + 6 * Math.sin(a0 * 4)}%)`; g.beginPath(); g.moveTo(m, m); g.arc(m, m, m * 0.56, a0, a1); g.closePath(); g.fill(); }
  g.beginPath(); g.arc(m, m, m * 0.57, 0, 7); g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.stroke();
  g.fillStyle = '#e3b865'; g.fillRect(0, 0, 18, 18); g.fillStyle = VINYL; g.fillRect(px - 18, 0, 18, 18); // swatches: brass (top-left), vinyl (top-right)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}
const UV_BRASS: [number, number] = [0.02, 0.98], UV_VINYL: [number, number] = [0.98, 0.98];
const withUV = (g0: THREE.BufferGeometry, uv: [number, number]) => { const g = g0.index ? g0.toNonIndexed() : g0; const n = g.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = uv[0]; a[i * 2 + 1] = uv[1]; } g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; };

/** one record-disc wheel, axle along x, centred on its axle: a ROUND disc (radius r, width w) with a rounded vinyl lip, the label faces and a small brass hub, ONE mesh / ONE material. `userData.spin` = the node to rotate about x. */
export function recordWheel(r: number, w: number, face: THREE.Texture, seg = 32): THREE.Group {
  const g = new THREE.Group(); g.name = 'recordWheel'; const spin = new THREE.Group(); spin.name = 'spin'; g.add(spin);
  const hub = r * 0.2;
  const pts = [[r * 0.985, w / 2], [r, w * 0.34], [r, -w * 0.34], [r * 0.985, -w / 2]].map(([x, y]) => new THREE.Vector2(x, y));
  const edge = withUV(new THREE.LatheGeometry(pts, seg).rotateZ(Math.PI / 2), UV_VINYL);
  const hubG = withUV(new THREE.CylinderGeometry(hub, hub, w * 1.22, 10).rotateZ(Math.PI / 2), UV_BRASS);
  const capR = withUV(new THREE.SphereGeometry(hub * 0.8, 8, 4, 0, 6.2832, 0, 1.2).rotateZ(Math.PI / 2).translate(w * 0.61, 0, 0), UV_BRASS), capL = withUV(new THREE.SphereGeometry(hub * 0.8, 8, 4, 0, 6.2832, 0, 1.2).rotateZ(-Math.PI / 2).translate(-w * 0.61, 0, 0), UV_BRASS);
  const f1 = new THREE.CircleGeometry(r * 0.984, seg).rotateY(Math.PI / 2).translate(w / 2 + 0.0008, 0, 0), f2 = new THREE.CircleGeometry(r * 0.984, seg).rotateY(-Math.PI / 2).translate(-w / 2 - 0.0008, 0, 0); // radial uv from the circle
  const keep = (x: THREE.BufferGeometry) => { const y = x.index ? x.toNonIndexed() : x; y.deleteAttribute('color'); return y; };
  const mesh = new THREE.Mesh(mergeGeometries([edge, hubG, capR, capL, f1, f2].map(keep))!, new THREE.MeshStandardMaterial({ map: face, roughness: 0.42, metalness: 0.05 })); mesh.name = 'wheel';
  spin.add(mesh); g.userData.spin = spin; g.userData.radius = r; g.userData.width = w; return g;
}

/** a scalloped petal-bell: an 8-petal flower cone (a trumpet flare with a cos(8 theta) lobe growing to the lip, the petal tips curl up), brass vertex colours. Mouth axis = +y, neck at the origin. R = the mouth radius, depth = the bell height. Open cone: render DOUBLE-sided. */
export function flowerBell(R: number, depth: number, petals = 8, rings = 10, seg = 48): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [], col: number[] = [], k = new THREE.Color();
  const prof = (t: number) => [0.045 * R + (R - 0.045 * R) * Math.pow(t, 2.1), depth * (t * 0.92 + 0.08 * t * t)] as const; // slow at the neck, fast at the lip
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, [r0, y] = prof(t), s = 0.17 * Math.pow(t, 2.4);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, lobe = Math.pow(0.5 + 0.5 * Math.cos(petals * a), 0.6), r = r0 * (1 - s + 2 * s * lobe), yy = y + (t > 0.85 ? (lobe - 0.5) * 0.09 * depth * ((t - 0.85) / 0.15) : 0);
      pos.push(Math.cos(a) * r, yy, Math.sin(a) * r); k.copy(disp(BRASS)).lerp(disp(BRASS_LIGHT), 0.45 * (0.5 + 0.5 * Math.cos(petals * a)) * t).lerp(disp(BRASS_DEEP), 0.95 * (1 - Math.min(1, Math.max(0, (t - 0.3) / 0.65)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, (t - 0.3) / 0.65))))); col.push(k.r, k.g, k.b);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g.toNonIndexed();
}

/** the brass flower horn geometry: a goose-neck tube (Catmull-Rom, rises and bends forward) ending in the scalloped bell. Origin = the base of the neck, +y up; the mouth faces forward (+z), up and a little to the rider's left. */
export function hornGeometry(mouthR = 0.17, neck = 0.15): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, neck * 0.55, -0.005), new THREE.Vector3(0, neck * 0.95, 0.03), new THREE.Vector3(0, neck * 1.1, 0.085), new THREE.Vector3(0, neck * 1.08, 0.14)]);
  const tube = paint(new THREE.TubeGeometry(curve, 14, 0.03, 7, false), BRASS);
  const collar = paint(new THREE.TorusGeometry(0.03, 0.008, 5, 12).rotateX(Math.PI / 2).translate(0, neck * 0.28, 0), BRASS_LIGHT), base = paint(new THREE.CylinderGeometry(0.026, 0.032, 0.024, 8).translate(0, 0.006, 0), BRASS_DARK);
  const bell = flowerBell(mouthR, mouthR * 1.9); const tip = curve.getPoint(1);
  bell.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.5, 0.86).normalize())); bell.rotateY(0.2); bell.translate(tip.x, tip.y, tip.z);
  return mergeGeometries([tube, collar, base, bell])!;
}
/** the handlebar: a brass bar across (x) + a stem going down into the body + pink grip knobs at the ends. Origin = the middle of the bar. */
export function barGeometry(span = 0.5): THREE.BufferGeometry {
  // each half: a curve from the stem out and BACK / down towards the rider (the concept's swept grips), then the pink grip + a round pink knob at the end
  const half = (s: number) => {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * span * 0.25, 0.012, -0.008), new THREE.Vector3(s * span * 0.42, 0.004, -0.05), new THREE.Vector3(s * span * 0.5, -0.02, -0.1)]);
    const end = c.getPoint(1), dir = c.getTangent(1);
    const tube = paint(new THREE.TubeGeometry(c, 10, 0.0105, 6, false), BRASS);
    const grip = paint(new THREE.CylinderGeometry(0.017, 0.017, 0.085, 7).rotateX(Math.PI / 2).translate(0, 0, 0), PINK); grip.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().normalize())); grip.translate(end.x + dir.x * 0.03, end.y + dir.y * 0.03, end.z + dir.z * 0.03);
    const knob = paint(new THREE.SphereGeometry(0.036, 9, 6), PINK); knob.translate(end.x + dir.x * 0.085, end.y + dir.y * 0.085, end.z + dir.z * 0.085);
    return [tube, grip, knob];
  };
  const stem = paint(new THREE.CylinderGeometry(0.013, 0.017, 0.17, 6).translate(0, -0.085, 0), BRASS);
  return mergeGeometries([stem, ...half(1), ...half(-1)])!;
}
/** the pearl headlamp: a brass ring + a pearl dome (vertex colours white -> pastel lilac / cream: no texture), axis +z (the lens faces forward). R = the pearl radius. Origin = the centre of the ring. */
export function lampGeometry(R = 0.065): THREE.BufferGeometry {
  const ring = paint(new THREE.TorusGeometry(R * 1.04, R * 0.2, 6, 20), BRASS), back = paint(new THREE.CylinderGeometry(R * 1.02, R * 1.02, R * 0.3, 16).rotateX(Math.PI / 2).translate(0, 0, -R * 0.12), BRASS_DARK);
  const dome = new THREE.SphereGeometry(R, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2); dome.scale(1, 1, 0.7);
  const pearl = paint(dome, (i, g) => { const p = new THREE.Vector3().fromBufferAttribute(g.attributes.position, i).normalize(); const t = 0.5 + 0.5 * Math.sin(p.x * 3.1 + p.y * 2.2); return disp('#ffffff').lerp(disp(t > 0.5 ? '#dfeefc' : '#f6e1f3'), 0.55 * Math.abs(t - 0.5) * 2 + 0.15).lerp(disp('#f9e7c9'), Math.max(0, 0.5 - p.z) * 0.6); });
  const lamp = mergeGeometries([ring, back, pearl])!; lamp.rotateX(-0.45); return lamp; // faces forward and a little up, like the concept
}
/** ALL the static procedural bits of the trike in ONE mesh (1 draw): handlebar at `bar`, horn at `horn`, lamp at `lamp` (anchors of trike-body.anchors.json, body frame) */
export function accessories(a: { bar: number[]; span: number; horn: number[]; mouthR: number; neck: number; lamp: number[]; lampR: number }): THREE.Mesh {
  const put = (g: THREE.BufferGeometry, p: number[]) => g.translate(p[0], p[1], p[2]);
  const geo = mergeGeometries([put(barGeometry(a.span), a.bar), put(hornGeometry(a.mouthR, a.neck), a.horn), put(lampGeometry(a.lampR), a.lamp)])!;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.04, roughness: 0.42, side: THREE.DoubleSide })); m.name = 'trikeAccessories'; return m;
}
