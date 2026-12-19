import * as THREE from 'three';
import { bend, fadeable } from './look';
import type { TreeSpot } from '@/lib/meadow/world';
import type { WorldLook } from '@/lib/planet/planets';

/**
 * The oshi-tree DOORS (owner 2026-12-19: "you can't tell the oshi trees can be entered, and a butterfly tap sometimes took me in"):
 * every oshi tree (the 8 plaza ring trees, the sky islands' trees) gets a painted round wooden door at its trunk base, and ONLY a tap on
 * the door enters (MeadowCanvas pick: seat > butterfly / friend > door > nothing).
 *
 * Cost: one InstancedMesh of a flat card (2 triangles per door, one draw for all doors), one 256x320 canvas texture painted once.
 * Depth-tested and depth-written like any solid (alpha test cut-out): a tree / friend in front hides it (RULEBOOK R-LOOK-11), and it fades
 * with its own tree when that tree is faded for blocking the player. The camera never turns (it looks north), so the doors face +z.
 *
 * Planet hook: `DOOR_PAINTERS[style]` paints the card; a planet picks its style (PlanetConfig.world.door, default 'wood').
 * 'shell' is a first Mercury-style example (a scallop-shell door); new planets add a painter here.
 */
export type DoorStyle = NonNullable<WorldLook['door']>;
/** the card in world units for a 5.6-tall tree (scaled with the tree's height); the door's own opening is ~62 % of the card */
export const DOOR_W = 1.2;
export const DOOR_H = 1.5;
/** how far in front of the trunk's axis the card stands (clear of the root flare) */
export const DOOR_Z = 0.95;
/** a door tree's trunk is this much stouter (xz) than a plain tree's: at the door's height it is wider than the door's root arch */
export const TRUNK_K = 1.5;
/** the card's foot sits on the trunk's front root (its step reads as a step, not hidden in the root) */
export const DOOR_LIFT = 0.17;
const TEX_W = 256, TEX_H = 320;
/** painted at this many pixels per paint unit (R131: the door was a small grainy 256 x 320 card; 2x gives a sharp, smooth line at iPad size) */
const DOOR_RES = 2;

const rnd = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

/** a slightly wobbly brush outline along a path given as points (the gouache ink line: never pure black, varying width) */
function inkPath(g: CanvasRenderingContext2D, pts: [number, number][], w: number, col: string, close = true, seed = 3) {
  const r = rnd(seed);
  g.strokeStyle = col;
  g.lineCap = g.lineJoin = 'round';
  for (let pass = 0; pass < 2; pass++) {
    g.lineWidth = w * (pass ? 0.55 : 1);
    g.globalAlpha = pass ? 0.5 : 0.95;
    g.beginPath();
    pts.forEach(([x, y], i) => {
      const jx = (r() - 0.5) * w * 0.12, jy = (r() - 0.5) * w * 0.12;
      if (i === 0) g.moveTo(x + jx, y + jy);
      else g.lineTo(x + jx, y + jy);
    });
    if (close) g.closePath();
    g.stroke();
  }
  g.globalAlpha = 1;
}
/** points of a round-topped door outline: a half circle on two straight sides */
function archPts(cx: number, top: number, w: number, bot: number, n = 22): [number, number][] {
  const r = w / 2, cy = top + r;
  const out: [number, number][] = [[cx - r, bot]];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI + (i / n) * Math.PI;
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  out.push([cx + r, bot]);
  return out;
}
function fillPts(g: CanvasRenderingContext2D, pts: [number, number][], fill: string | CanvasGradient) {
  g.fillStyle = fill;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fill();
}

/** the honey-wood round door (My Tree's door and the frame kit's family): bark root arch, plank door, a tiny round window and knob, a cream step */
function paintWood(g: CanvasRenderingContext2D) {
  const W = TEX_W, H = TEX_H, INK = '#5b3a22';
  const cx = W / 2;
  // a soft contact shadow under the step (the door sits ON the ground)
  g.fillStyle = 'rgba(60,35,15,0.30)';
  g.beginPath();
  g.ellipse(cx, H - 11, 112, 13, 0, 0, Math.PI * 2);
  g.fill();
  // the step: a cream flat stone, slightly wider than the arch
  g.fillStyle = '#efe2c4';
  g.beginPath();
  g.ellipse(cx, H - 22, 104, 18, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#dccba4';
  g.beginPath();
  g.ellipse(cx, H - 17, 100, 13, 0, 0, Math.PI);
  g.fill();
  inkPath(g, Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return [cx + Math.cos(a) * 104, H - 22 + Math.sin(a) * 18] as [number, number]; }), 7, INK, true, 11);
  // the root arch: bark (the trunk's honey-brown, a little deeper), with two root feet curling out onto the step
  const outer = archPts(cx, 22, 214, H - 30);
  const barkG = g.createLinearGradient(0, 22, 0, H);
  barkG.addColorStop(0, '#c98a45');
  barkG.addColorStop(1, '#a8692f');
  fillPts(g, outer, barkG);
  for (const s of [-1, 1]) {
    g.fillStyle = '#b07136';
    g.beginPath();
    g.ellipse(cx + s * 100, H - 34, 30, 15, s * 0.35, 0, Math.PI * 2);
    g.fill();
    inkPath(g, Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return [cx + s * 100 + Math.cos(a) * 30, H - 34 + Math.sin(a) * 15 * (1 + 0.1 * Math.sin(a * 3))] as [number, number]; }), 7.5, INK, true, 17 + s);
  }
  // bark streaks
  g.strokeStyle = '#8f5526';
  g.globalAlpha = 0.45;
  g.lineWidth = 3;
  for (const [x, y0, y1] of [[cx - 92, 120, 230], [cx + 90, 110, 250], [cx - 60, 40, 70], [cx + 64, 44, 66]] as const) {
    g.beginPath();
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + 6, (y0 + y1) / 2, x - 2, y1);
    g.stroke();
  }
  g.globalAlpha = 1;
  inkPath(g, outer, 10, INK, true, 5);
  // the door: honey planks in a round top
  const dw = 150, dtop = 60, dbot = H - 34;
  // the recess: a dark band round the door (it is set INTO the trunk), deeper at the top where the arch overhangs
  fillPts(g, archPts(cx, dtop - 10, dw + 20, dbot), '#6b3d18');
  g.fillStyle = 'rgba(40,20,8,0.35)';
  g.fillRect(cx - dw / 2 - 10, dtop + 60, 10, dbot - dtop - 60);
  const door = archPts(cx, dtop, dw, dbot);
  const wood = g.createLinearGradient(cx - dw / 2, 0, cx + dw / 2, 0);
  wood.addColorStop(0, '#e9b766');
  wood.addColorStop(0.5, '#f4cd83');
  wood.addColorStop(1, '#d99d4c');
  fillPts(g, door, wood);
  g.save();
  g.beginPath();
  door.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.clip();
  // plank seams + a soft shade at the top of the arch (the door is set back in the root arch)
  g.strokeStyle = '#a86b33';
  g.lineWidth = 3;
  g.globalAlpha = 0.7;
  for (const k of [-1.5, -0.5, 0.5, 1.5]) {
    const x = cx + k * (dw / 4);
    g.beginPath();
    g.moveTo(x, dtop - 4);
    g.lineTo(x + (k % 1 ? 1.5 : -1), dbot);
    g.stroke();
  }
  g.globalAlpha = 0.22;
  g.fillStyle = '#6b3d18';
  g.fillRect(cx - dw / 2, dtop - 10, dw, 26);
  // two cross boards
  g.globalAlpha = 1;
  g.fillStyle = '#d9a05a';
  for (const y of [dtop + 95, dbot - 48]) {
    g.fillRect(cx - dw / 2, y, dw, 14);
    g.strokeStyle = '#a86b33';
    g.lineWidth = 2.5;
    g.strokeRect(cx - dw / 2, y, dw, 14);
  }
  // wood grain on each plank, two iron hinge straps with rivets
  g.strokeStyle = '#b97c3a';
  g.lineWidth = 1.6;
  g.globalAlpha = 0.55;
  const gr = rnd(41);
  for (let k = 0; k < 14; k++) {
    const x = cx - dw / 2 + 6 + gr() * (dw - 12), y0 = dtop + 10 + gr() * (dbot - dtop - 70);
    g.beginPath();
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + 3, y0 + 18, x - 1, y0 + 34 + gr() * 18);
    g.stroke();
  }
  g.globalAlpha = 1;
  for (const y of [dtop + 99, dbot - 44]) {
    g.fillStyle = '#4b3a34';
    g.beginPath();
    g.roundRect(cx - dw / 2 + 2, y - 1, 64, 12, 5);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.stroke();
    g.fillStyle = '#9b8a7c';
    for (const rx of [10, 34, 56]) { g.beginPath(); g.arc(cx - dw / 2 + rx, y + 5, 2.4, 0, Math.PI * 2); g.fill(); }
  }
  g.restore();
  inkPath(g, door, 8, INK, true, 7);
  // a tiny round window high in the door (reads as 'a little house in the tree')
  g.fillStyle = '#fff1cf';
  g.beginPath();
  g.arc(cx, dtop + 48, 19, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#f0c879';
  g.beginPath();
  g.arc(cx + 4, dtop + 52, 13, 0, Math.PI * 2);
  g.fill();
  inkPath(g, Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2; return [cx + Math.cos(a) * 19, dtop + 48 + Math.sin(a) * 19] as [number, number]; }), 6, INK, true, 23);
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx - 19, dtop + 48);
  g.lineTo(cx + 19, dtop + 48);
  g.moveTo(cx, dtop + 29);
  g.lineTo(cx, dtop + 67);
  g.stroke();
  // the knob: a small brass-honey dot with an ink rim and one white paint dab
  g.fillStyle = '#c4883d';
  g.beginPath();
  g.arc(cx + 46, dtop + 140, 10, 0, Math.PI * 2);
  g.fill();
  inkPath(g, Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [cx + 46 + Math.cos(a) * 10, dtop + 140 + Math.sin(a) * 10] as [number, number]; }), 5, INK, true, 29);
  g.fillStyle = '#fff8e6';
  g.beginPath();
  g.arc(cx + 43, dtop + 136, 3, 0, Math.PI * 2);
  g.fill();
  // an iron ring handle round the knob
  g.strokeStyle = '#4b3a34';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(cx + 46, dtop + 150, 9, 0, Math.PI * 2);
  g.stroke();
}

/** a scallop-shell door (an example for a sea planet): pastel shell ribs in a coral arch */
function paintShell(g: CanvasRenderingContext2D) {
  const W = TEX_W, H = TEX_H, INK = '#5d4660', cx = W / 2;
  g.fillStyle = '#f3e6d6';
  g.beginPath();
  g.ellipse(cx, H - 22, 104, 18, 0, 0, Math.PI * 2);
  g.fill();
  const outer = archPts(cx, 22, 214, H - 30);
  fillPts(g, outer, '#f2a7a0');
  inkPath(g, outer, 10, INK, true, 5);
  const dw = 150, dtop = 60, dbot = H - 34, door = archPts(cx, dtop, dw, dbot);
  fillPts(g, door, '#fbe1e6');
  g.save();
  g.beginPath();
  door.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.clip();
  g.strokeStyle = '#e3a6b6';
  g.lineWidth = 5;
  for (let k = -3; k <= 3; k++) {
    g.beginPath();
    g.moveTo(cx, dbot + 10);
    g.lineTo(cx + k * 30, dtop - 10);
    g.stroke();
  }
  g.restore();
  inkPath(g, door, 8, INK, true, 7);
  g.fillStyle = '#c99bd6';
  g.beginPath();
  g.arc(cx + 46, dtop + 140, 10, 0, Math.PI * 2);
  g.fill();
}

export const DOOR_PAINTERS: Record<DoorStyle, (g: CanvasRenderingContext2D) => void> = { wood: paintWood, shell: paintShell };

/** the trees that have a door: the oshi trees (ring) and, on a sky island, the big centre category tree */
export const doorTrees = (trees: TreeSpot[], island: boolean) => trees.filter((t) => t.kind === 'ring' || (island && t.kind === 'home'));
/** the door's world point (card centre) for a tree */
export const doorSpot = (t: TreeSpot) => {
  const s = t.h / 5.6;
  return { x: t.x, y: (DOOR_LIFT + DOOR_H * 0.48) * s, z: t.z + DOOR_Z * s, w: DOOR_W * s, h: DOOR_H * s };
};

/** screen-space door hit: generous (>= 44 px across, grows when the door is far / small) */
export function doorHit(c: { x: number; y: number }, wPx: number, hPx: number, x: number, y: number) {
  const hw = Math.max(26, wPx * 0.62), hh = Math.max(30, hPx * 0.6);
  return Math.abs(x - c.x) <= hw && Math.abs(y - c.y) <= hh;
}

export function createOshiDoors(keep: <T extends { dispose(): void }>(x: T) => T, trees: TreeSpot[], style: DoorStyle = 'wood') {
  const list = trees;
  const cv = document.createElement('canvas');
  cv.width = TEX_W * DOOR_RES;
  cv.height = TEX_H * DOOR_RES;
  const g = cv.getContext('2d')!;
  g.scale(DOOR_RES, DOOR_RES);
  (DOOR_PAINTERS[style] ?? paintWood)(g);
  const tex = keep(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const geo = keep(new THREE.PlaneGeometry(DOOR_W, DOOR_H).translate(0, DOOR_H / 2, 0));
  geo.setAttribute('aFade', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, list.length)), 1));
  const mat = keep(fadeable(bend(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, alphaToCoverage: true }), 'door'), true, 'door'));
  mat.depthWrite = true;
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.12, 0, 0));
  list.forEach((t, i) => {
    const s = t.h / 5.6;
    mesh.setMatrixAt(i, m.compose(new THREE.Vector3(t.x, DOOR_LIFT * s, t.z + DOOR_Z * s), q, new THREE.Vector3(s, s, s)));
  });
  mesh.count = list.length;
  mesh.frustumCulled = false;
  mesh.renderOrder = 0;
  return {
    mesh,
    trees: list,
    /** fades (0..1) per door, in `trees` order */
    setFades(f: (t: TreeSpot) => number) {
      const a = geo.attributes.aFade as THREE.InstancedBufferAttribute;
      list.forEach((t, i) => a.setX(i, f(t)));
      a.needsUpdate = true;
    },
  };
}
