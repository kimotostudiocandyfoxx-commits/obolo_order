import * as THREE from 'three';

/**
 * The launch's painted puffs and sparkles: two small instanced meshes (clouds, stars) of camera-facing quads with a hand-painted texture each (flat cream / peach / lilac blobs with brush speckles,
 * four-point stars), flat colour, normal blending (no glow, no bloom). A puff grows while it drifts and shrinks away at the end of its life (no per-particle alpha needed). 2 draws, only while any is alive.
 */
const CLOUDS = 44, STARS = 28;
type P = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; s0: number; s1: number; rot: number; spin: number };
function cloudTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
  const blob = (x: number, y: number, r: number, col: string, a: number) => { g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  blob(64, 70, 46, '#e9dcff', 1); blob(40, 76, 30, '#e9dcff', 1); blob(88, 78, 30, '#e9dcff', 1); // the lilac rim
  blob(64, 64, 42, '#fff0dc', 1); blob(42, 72, 27, '#fff0dc', 1); blob(86, 72, 27, '#fff0dc', 1); blob(64, 44, 24, '#fff7ea', 1);
  blob(52, 52, 14, '#ffffff', 0.9); blob(80, 60, 9, '#ffd9c4', 0.55);
  g.globalAlpha = 0.35; g.strokeStyle = '#d9c3ee'; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 7; i++) { g.beginPath(); g.moveTo(26 + i * 12, 96); g.quadraticCurveTo(34 + i * 12, 104 + (i % 3) * 3, 44 + i * 12, 98); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function starTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!;
  g.translate(32, 32); g.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 7 : 28; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fillStyle = '#fff3b8'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#f1b6c9'; g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** the puff's picture as a data URL (the DOM layer of the hand-over poof draws the very same picture) */
let cloudUrl: string | null = null;
export const cloudDataUrl = (): string => { if (!cloudUrl) { const t = cloudTex(); cloudUrl = (t.image as HTMLCanvasElement).toDataURL('image/png'); t.dispose(); } return cloudUrl; };
export type RocketFx = {
  /** the hand-over poof: puffs born at the given spots (lib/moon3d/poof.ts poofSpots), they grow to s1 and are kept until cleared */
  spawn: (spots: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; s0: number; s1: number }[]) => void;
  /** every live puff: its world place and its drawn size now (world units), for the 2D layer */
  snapshot: () => { x: number; y: number; z: number; size: number; rot: number }[];
  /** a burst of cloud puffs (and a few stars) round (x, y, z), `radius` wide, `big` = more and larger */
  burst: (x: number, y: number, z: number, radius: number, big: boolean) => void;
  /** one drifting cloud puff of the exhaust trail */
  trail: (x: number, y: number, z: number, size: number) => void;
  update: (dt: number, cam: THREE.Camera) => void; live: () => number; clear: () => void; dispose: () => void;
};
export function createRocketFx(scene: THREE.Scene, decorate: <M extends THREE.Material>(m: M, key: string) => M): RocketFx {
  const geo = new THREE.PlaneGeometry(1, 1);
  const ct = cloudTex(), st = starTex();
  const cm = decorate(new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false }), 'rocketPuff');
  const sm = decorate(new THREE.MeshBasicMaterial({ map: st, transparent: true, depthWrite: false, fog: false }), 'rocketStar');
  const clouds = new THREE.InstancedMesh(geo, cm, CLOUDS), stars = new THREE.InstancedMesh(geo, sm, STARS);
  for (const m of [clouds, stars]) { m.frustumCulled = false; m.renderOrder = 4; m.count = 0; scene.add(m); }
  const cp: P[] = [], sp: P[] = [];
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const add = (list: P[], cap: number, p: P) => { if (list.length >= cap) list.shift(); list.push(p); };
  const mk = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number): P => ({ x, y, z, vx, vy, vz, age: 0, life, s0, s1, rot: rnd() * 6.28, spin: (rnd() - 0.5) * 0.8 });
  const q = new THREE.Quaternion(), qz = new THREE.Quaternion(), m4 = new THREE.Matrix4(), s3 = new THREE.Vector3(), p3 = new THREE.Vector3(), zAxis = new THREE.Vector3(0, 0, 1);
  const fill = (mesh: THREE.InstancedMesh, list: P[], cam: THREE.Camera) => {
    let n = 0;
    for (const p of list) {
      const u = p.age / p.life, grow = p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - Math.min(1, u * 1.6), 2)), shrink = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35, sc = Math.max(0.001, grow * shrink);
      qz.setFromAxisAngle(zAxis, p.rot + p.spin * p.age); q.copy(cam.quaternion).multiply(qz);
      m4.compose(p3.set(p.x, p.y, p.z), q, s3.set(sc, sc, sc)); mesh.setMatrixAt(n++, m4);
    }
    mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
  };
  const step = (list: P[], dt: number) => { for (const p of list) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vx *= 1 - 0.9 * dt; p.vy *= 1 - 0.6 * dt; p.vz *= 1 - 0.9 * dt; } for (let i = list.length - 1; i >= 0; i--) if (list[i].age >= list[i].life) list.splice(i, 1); };
  return {
    burst: (x, y, z, radius, big) => {
      const n = big ? 9 : 5;
      for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + rnd() * 0.6, d = radius * (0.35 + rnd() * 0.65); add(cp, CLOUDS, mk(x + Math.cos(a) * d * 0.5, y + 0.05 + rnd() * 0.1, z + Math.sin(a) * d * 0.5, Math.cos(a) * d * 0.9, 0.25 + rnd() * 0.4, Math.sin(a) * d * 0.9, 1.7 + rnd() * 0.8, radius * 0.18, radius * (big ? 0.55 : 0.42))); }
      for (let i = 0; i < (big ? 6 : 3); i++) { const a = rnd() * 6.28; add(sp, STARS, mk(x, y + 0.2, z, Math.cos(a) * radius * 0.8, 0.8 + rnd() * 1.2, Math.sin(a) * radius * 0.8, 1.3 + rnd() * 0.7, radius * 0.07, radius * 0.11)); }
    },
    spawn: (spots) => { for (const q of spots) add(cp, CLOUDS, mk(q.x, q.y, q.z, q.vx, q.vy, q.vz, q.life, q.s0, q.s1)); },
    snapshot: () => cp.map((p) => { const u = p.age / p.life, grow = p.s0 + (p.s1 - p.s0) * (1 - Math.pow(1 - Math.min(1, u * 1.6), 2)), shrink = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35; return { x: p.x, y: p.y, z: p.z, size: Math.max(0.001, grow * shrink), rot: p.rot + p.spin * p.age }; }),
    trail: (x, y, z, size) => { add(cp, CLOUDS, mk(x + (rnd() - 0.5) * size * 0.3, y, z + (rnd() - 0.5) * size * 0.3, (rnd() - 0.5) * 0.5, 0.1, (rnd() - 0.5) * 0.5, 2.2, size * 0.4, size * 1.1)); if (rnd() < 0.3) add(sp, STARS, mk(x, y, z, (rnd() - 0.5), 0.2, (rnd() - 0.5), 1.4, size * 0.2, size * 0.3)); },
    update: (dt, cam) => { step(cp, dt); step(sp, dt); fill(clouds, cp, cam); fill(stars, sp, cam); },
    live: () => cp.length + sp.length, clear: () => { cp.length = sp.length = 0; clouds.count = stars.count = 0; clouds.visible = stars.visible = false; },
    dispose: () => { scene.remove(clouds, stars); geo.dispose(); ct.dispose(); st.dispose(); cm.dispose(); sm.dispose(); clouds.dispose(); stars.dispose(); },
  };
}
