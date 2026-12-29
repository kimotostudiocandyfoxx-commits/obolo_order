import * as THREE from 'three';
import { DOME, DEG, type V3 } from '@/lib/moon3d/params';
import {
  BROWSE, canUndo, cellOf, collageOf, createFolder, deleteFolder, focusFolder, focusIndex, itemPose, newState, placeEntry, pushUndo, pxPerFolder, pxPerItem, removeFromFolder,
  entriesOf, bottomUp, renameFolder, rowPose, rowStepFor, rowsOf, rubber, snapFolder, snapItem, stepFolder, stepItem, tapItem, tickState, undoLeft, unbundle, makeBundle, addToBundle, viewOf,
  viewScale, windowOf, rowElFor, type BrowseFolder, type BrowseItem, type CollectionSource, type Pose, type Undo,
} from '@/lib/moon3d/domeBrowse';
import { rng } from './paint';
import type { DomeTheme } from '@/lib/bluena/domeThemes';
import { MOON, viewForPlanet } from '@/lib/bluena/planetView';
import { PL, rowName, loadDomeFonts, type TypeSet } from '@/lib/bluena/planetariumTheme';
import { SHELF_COLORS, PLANET_BASE, MARKS, ringStrokes, ringSeed, BADGE, LETTER_FONT, NOTE, VTAG, starPath, CLOUD_MARK, PEBBLE, TAG, tagOutline, smoothPath } from '@/lib/bluena/shelfStyle';
import { CINEMA, LIFT, entranceEndMs, liftStep, rowK } from '@/lib/bluena/cinema';

/**
 * The seated view's collection browser on the glass: FOLDER ROWS stacked vertically (the focused one large and centred, the neighbours above / below smaller
 * and faded), each row a line of ROUND thumbnails sliding sideways (lib/moon3d/domeBrowse.ts has the layout, snapping and focus rules; tested).
 * Drawing: ONE merged geometry of 28 quads (4 row buffers x 7 slots, all alive at most) with ONE shared atlas texture (the circle mask, the soft dark backing,
 * the dry-brush ring and the song badge are baked into each cell when it is filled, so nothing else is drawn per item), plus one tiny label mesh
 * (4 hand-painted tabs in a second small atlas). Two draws, ~64 triangles. The vertex arrays are preallocated and only rewritten while something moves.
 * Textures alive: 2 (the atlas and the label atlas); the pictures themselves are fetched lazily into a 16-entry LRU, drawn into their cell and never uploaded
 * one by one (the atlas is re-uploaded at most once per frame, only when a cell changed).
 */
/** what the page's flat buttons need to know (sent whenever it changes, never per frame) */
export type BrowseUi = {
  edit: boolean; mode: 'copy' | 'move';
  /** performance.now() at which the undo runs out (0 = nothing to undo) */
  undoAt: number;
  /** the title of the opened bundle (the sub-row is showing), else null */
  inBundle: string | null;
  focus: { index: number; id: string; title: string; user: boolean; empty: boolean; count: number };
  toast: string;
};
export type BrowseEvent =
  | { type: 'open'; folder: BrowseFolder; item: BrowseItem }
  | { type: 'focus'; folder: number; index: number }
  | { type: 'moved' }
  | { type: 'ui'; ui: BrowseUi }
  | { type: 'rename'; folder: number; title: string }
  /** a bundle icon was tapped: the host unfolds its column beside it (rect = the icon's circle in canvas client px) */
  | { type: 'bundle'; folder: BrowseFolder; item: BrowseItem; rect: { x: number; y: number; size: number } };
export type DomeBrowser = {
  group: THREE.Group;
  load: (renderer?: THREE.WebGLRenderer) => Promise<void>;
  setProgress: (p: number) => void;
  /** the swipe-to-leave gesture's view of the rows (owner 12/21): on the LAST row the finger may pull up past it, on the FIRST row down past it; `busy` = a large view / edit mode / an opened bundle is up (no leaving then) */
  edges: () => { atTop: boolean; atBottom: boolean; busy: boolean };
  /** is a thumbnail (or its row label) under this canvas point: the sky swipe never takes such a press */
  hitsItem: (x: number, y: number) => boolean;
  tick: (t: number) => void;
  dispose: () => void;
  stats: { pictures: number; tris: number; draws: number };
  /** the canvas size in px (the swipe distances and the narrow-view scale follow it) */
  setView: (w: number, h: number) => void;
  /** pointer input, in canvas px; returns true while the browser owns the gesture */
  down: (x: number, y: number, ts: number) => boolean;
  move: (x: number, y: number, ts: number) => boolean;
  up: (x: number, y: number, ts: number, cancelled?: boolean) => boolean;
  key: (k: string) => boolean;
  setOpen: (open: boolean) => void;
  focused: () => { folder: BrowseFolder; item: BrowseItem; fi: number; ii: number };
  /** editing (also entered by a long press): the flat buttons call these */
  setEdit: (b: boolean) => void;
  setMode: (m: 'copy' | 'move') => void;
  undo: () => void;
  addFolder: () => void;
  deleteFocused: () => void;
  closeBundle: () => void;
  /** the planet strip's choice ('moon' = all): the rows show only that planet's works */
  setPlanet: (id: string) => void;
  /** the id of the bundle whose column is open (its icon shows the open ring; the edge-swipe leave is off meanwhile), or null */
  setColumn: (id: string | null) => void;
  /** the next tap (the gesture that is just starting) must open nothing: it only closed a column */
  suppressNextTap: () => void;
  /** take a member out of a bundle (edit mode) */
  takeOut: (folderId: string, bundleId: string, workId: string) => void;
  rename: (folder: number, title: string) => void;
  /** the current library (tests / debug) */
  library: () => CollectionSource;
  /** replace the library (the core's shelf arrived, or changed behind the sofa's back: lib/bluena/sofaLink.ts): the rows are rebuilt, the focus is kept where it can be; clears the one-step undo */
  setSource: (next: CollectionSource) => void;
  ui: () => BrowseUi;
  debug: () => { f: number; tf: number; x: number[]; tx: number[]; used: number };
};

const S = 192, COLS = 4, ROWS = 7, N_CELLS = COLS * ROWS; // atlas 768 x 1344
const LW = 640, LH = 128; // a label tab (logical units; 5:1)
const KA = 2, KL = 3; // the canvases are painted at KA x (thumbnails) and KL x (labels) their logical size, so the painted details stay crisp on a dsf 3 phone
const K_IN = 0.985; // the thumbnails hang a hair inside the glass
const FONTS = '"Hiragino Maru Gothic ProN","Zen Maru Gothic","Yu Gothic","Noto Sans JP",sans-serif';
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const sstepD = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const pose: Pose = { x: 0, y: 0, size: 0, alpha: 0 };

export function createDomeBrowser(o: {
  /** degrees to lower every row (the sky prototype ?sky=1 makes room for the big planet above); 0 = unchanged */
  rowDrop?: number | ((w: number, h: number) => number);
  /** only the focused row shows its label (the sky layout: a faint label of the row above must never reach the planet) */
  soloLabel?: boolean;
  /** the seated planet space: thumbnails are the bare round picture on a soft dark feathered shadow (no rings) */
  feather?: boolean;
  /** the planetarium type direction: the labels are tracked English caps + a tiny Japanese line over a champagne hairline (no paper tag) */
  pl?: TypeSet | null;
  /** ?domestyle=1..5: the premium theme's frame / label tokens (null = the standard look) */
  theme?: DomeTheme | null;
  decorate?: <M extends THREE.Material>(m: M) => M;
  source: CollectionSource;
  /** the member's own edit changed the library (create / rename / move / copy / delete, undo): the host saves it (lib/bluena/sofaLink.ts); not called for `setSource` */
  onLibrary?: (prev: CollectionSource, next: CollectionSource) => void;
  /** the element the drag ghost lives in (the canvas's parent) */
  host: HTMLElement;
  eye: V3;
  gaze: V3;
  /** the world's projection with the globe bend (client px) */
  project: (x: number, y: number, z: number) => { x: number; y: number; z: number };
  onEvent: (e: BrowseEvent) => void;
  light: boolean;
  reduced: boolean;
}): DomeBrowser {
  const D = <M extends THREE.Material>(m: M): M => (o.decorate ? o.decorate(m) : m);
  // the library is edited in place by replacing it (immutable ops); the view (rows of items) is derived from it
  let lib = o.source;
  let undo: Undo = null;
  let openB: { folder: string; bundle: string } | null = null;
  // bottom-up (owner 2026-12-21): the rows are stored bottom first; the dome lays them out top-down, so it takes them reversed and starts focused on the LAST (bottom-most) row
  // the per-planet view (the strip at the bottom): 'moon' = everything; another planet = only its works, empty folders hidden (edit mode shows them dimmed, a folder just created stays)
  let planetId = MOON, freshFolder = '';
  const FEATHER = !!o.feather;
  const buildView = (open: { folder: string; bundle: string } | null) => bottomUp(viewForPlanet(lib, planetId, { edit, fresh: freshFolder, open }));
  let view: BrowseFolder[] = bottomUp(viewOf(lib, null));
  let st = newState(view.map((f) => f.items.length), view.length - 1);
  let edit = false, copyMode: 'copy' | 'move' = 'copy', toast = '';
  const group = new THREE.Group();
  group.name = 'domeBrowser';
  const R = DOME.r;
  const ex = o.eye.x, ey = o.eye.y, ez = o.eye.z, c0 = ex * ex + ey * ey + ez * ez - R * R;
  // the camera frame of the lying view: f = the gaze, cr = the screen's right (f x up), cu = the screen's up; rows are laid out in THIS frame so they are straight on the screen
  const gl = Math.hypot(o.gaze.x, o.gaze.y, o.gaze.z) || 1;
  const gzx = o.gaze.x / gl, gzy = o.gaze.y / gl, gzz = o.gaze.z / gl;
  let crx = gzy * 0 - gzz * 1, cry = 0, crz = gzx * 1 - gzy * 0; // f x (0,1,0) = (-fz, 0, fx)
  { const l = Math.hypot(crx, cry, crz) || 1; crx /= l; cry /= l; crz /= l; }
  const cux = cry * gzz - crz * gzy, cuy = crz * gzx - crx * gzz, cuz = crx * gzy - cry * gzx; // right x f
  const vux = cux, vuy = cuy, vuz = cuz; // the picture's up

  // ---- the atlas (circle mask + backing + dry-brush ring baked per cell) ----
  const atlasC = document.createElement('canvas');
  atlasC.width = S * COLS * KA; atlasC.height = S * ROWS * KA;
  const A = atlasC.getContext('2d')!;
  A.setTransform(KA, 0, 0, KA, 0, 0); A.imageSmoothingQuality = 'high';
  const atlas = new THREE.CanvasTexture(atlasC);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter; atlas.anisotropy = 1;
  const labC = document.createElement('canvas');
  labC.width = LW * KL; labC.height = LH * 4 * KL;
  const L = labC.getContext('2d')!;
  L.setTransform(KL, 0, 0, KL, 0, 0); L.imageSmoothingQuality = 'high';
  const labTex = new THREE.CanvasTexture(labC);
  labTex.colorSpace = THREE.SRGBColorSpace; labTex.generateMipmaps = true; labTex.minFilter = THREE.LinearMipmapLinearFilter; labTex.magFilter = THREE.LinearFilter; labTex.anisotropy = 8; // mipmaps + anisotropy: the label text stays sharp at the tag's on-screen size, also when the row is far

  // ---- geometry: N quads each, preallocated ----
  const mk = (n: number, uvOf: (q: number) => [number, number, number, number]) => {
    const pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), col = new Float32Array(n * 16), idx = new Uint16Array(n * 6);
    for (let q = 0; q < n; q++) {
      const [u0, v0, u1, v1] = uvOf(q);
      uv.set([u0, v0, u1, v0, u1, v1, u0, v1], q * 8);
      idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
      for (let k = 0; k < 4; k++) col.set([1, 1, 1, 0], q * 16 + k * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(ex, ey, ez), R * 2);
    return { g, pos, col };
  };
  const pics = mk(N_CELLS, (q) => { const cx = q % COLS, cy = Math.floor(q / COLS); return [cx / COLS, 1 - (cy + 1) / ROWS, (cx + 1) / COLS, 1 - cy / ROWS]; });
  const labs = mk(4, (q) => [0, 1 - (q + 1) / 4, 1, 1 - q / 4]);
  const mkMat = (map: THREE.Texture) => D(new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  // the focused thumbnail's lift shadow (a deeper soft feather under it; two quads so a hand-over between two thumbnails is smooth). A tiny texture painted once.
  const shC = document.createElement('canvas'); shC.width = shC.height = 128;
  { const g2 = shC.getContext('2d')!, g = g2.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(2,2,12,0.9)'); g.addColorStop(0.5, 'rgba(2,2,12,0.62)'); g.addColorStop(0.75, 'rgba(2,2,12,0.2)'); g.addColorStop(1, 'rgba(2,2,12,0)'); g2.fillStyle = g; g2.fillRect(0, 0, 128, 128); }
  const shTex = new THREE.CanvasTexture(shC); shTex.colorSpace = THREE.SRGBColorSpace; shTex.generateMipmaps = false; shTex.minFilter = THREE.LinearFilter;
  const shd = mk(2, () => [0, 0, 1, 1]);
  const picMat = mkMat(atlas), labMat = mkMat(labTex), shMat = mkMat(shTex);
  const shMesh = new THREE.Mesh(shd.g, shMat); shMesh.frustumCulled = false; shMesh.renderOrder = 7;
  const picMesh = new THREE.Mesh(pics.g, picMat), labMesh = new THREE.Mesh(labs.g, labMat);
  picMesh.frustumCulled = labMesh.frustumCulled = false;
  picMesh.renderOrder = 8; labMesh.renderOrder = 9;
  group.add(shMesh, picMesh, labMesh);

  // the centre / half-right of each live cell (screen hit tests on a tap)
  const ctr = new Float32Array(N_CELLS * 6);
  // the centre / half-right of the last quad written (the labels keep theirs for the long-press hit test)
  let ctrX = 0, ctrY = 0, ctrZ = 0, ctrRx = 0, ctrRy = 0, ctrRz = 0;
  const cellF = new Int16Array(N_CELLS).fill(-1), cellI = new Int16Array(N_CELLS).fill(-1), cellS = new Uint8Array(N_CELLS); // state 0 none, 1 placeholder, 2 picture
  const cellId: string[] = new Array(N_CELLS).fill(''); const cellE = new Uint8Array(N_CELLS); // what the cell shows (item id / bundle version) and whether it was drawn in edit mode
  const labCtr = new Float32Array(4 * 6); const labUsed = [false, false, false, false]; const labT: string[] = ['', '', '', ''];
  const used = new Uint8Array(N_CELLS);
  const cellA = new Float32Array(N_CELLS);
  const cellL = new Float32Array(N_CELLS); // each cell's lift level (the focused thumbnail eases up, the others back down)
  let liftBusy = false, curDt = 0.016;
  // the entrance (owner 12/21 'house lights'): ms since the dome began to rise; rows fade / rise in with a stagger, the focused row first
  let entT = 0, entOn = false;
  let usedN = 0;

  /** the quad `q` of a geometry at (az, el) from the gaze azimuth, angular size w x h (deg), alpha a; writes ctr when c >= 0 */
  const quad = (g: { pos: Float32Array; col: Float32Array }, q: number, az: number, el: number, w: number, h: number, a: number, c: number, shade: number, roll = 0) => {
    // the ray through the screen point (az deg right, el deg up of the gaze line)
    const tx = Math.tan(az * DEG), ty = Math.tan(el * DEG);
    let dx = gzx + crx * tx + cux * ty, dy = gzy + cry * tx + cuy * ty, dz = gzz + crz * tx + cuz * ty;
    const dl = Math.hypot(dx, dy, dz); dx /= dl; dy /= dl; dz /= dl;
    const b = ex * dx + ey * dy + ez * dz;
    const tk = (-b + Math.sqrt(Math.max(0, b * b - c0))) * K_IN;
    const px = ex + dx * tk, py = ey + dy * tk, pz = ez + dz * tk;
    // n = toward the eye = -d; right = vup x n; up = n x right
    const nx = -dx, ny = -dy, nz = -dz;
    let rx = vuy * nz - vuz * ny, ry = vuz * nx - vux * nz, rz = vux * ny - vuy * nx;
    const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    let ux = ny * rz - nz * ry, uy = nz * rx - nx * rz, uz = nx * ry - ny * rx;
    if (roll) { const cr = Math.cos(roll), sr = Math.sin(roll); const ax = rx, ay = ry, az2 = rz; rx = ax * cr + ux * sr; ry = ay * cr + uy * sr; rz = az2 * cr + uz * sr; ux = ux * cr - ax * sr; uy = uy * cr - ay * sr; uz = uz * cr - az2 * sr; }
    const hw = tk * Math.tan((w * DEG) / 2), hh = tk * Math.tan((h * DEG) / 2);
    const P = g.pos, i = q * 12;
    for (let k = 0; k < 4; k++) {
      const sx = k === 0 || k === 3 ? -1 : 1, sy = k < 2 ? -1 : 1;
      P[i + k * 3] = px + rx * hw * sx + ux * hh * sy;
      P[i + k * 3 + 1] = py + ry * hw * sx + uy * hh * sy;
      P[i + k * 3 + 2] = pz + rz * hw * sx + uz * hh * sy;
      const ci = q * 16 + k * 4;
      g.col[ci] = g.col[ci + 1] = g.col[ci + 2] = shade; g.col[ci + 3] = a;
    }
    ctrX = px; ctrY = py; ctrZ = pz; ctrRx = rx * hw; ctrRy = ry * hw; ctrRz = rz * hw;
    if (c >= 0) { const j = c * 6; ctr[j] = px; ctr[j + 1] = py; ctr[j + 2] = pz; ctr[j + 3] = rx * hw; ctr[j + 4] = ry * hw; ctr[j + 5] = rz * hw; }
  };
  const hide = (g: { pos: Float32Array; col: Float32Array }, q: number) => { g.pos.fill(0, q * 12, q * 12 + 12); for (let k = 0; k < 4; k++) g.col[q * 16 + k * 4 + 3] = 0; };

  // ---- painting a cell ----
  const placeholderCols: readonly string[] = SHELF_COLORS.placeholders;
  const TAU = 6.2832;
  let freshId = '', freshUntil = 0;
  const drawCover = (img: HTMLImageElement | null, id: string, x: number, y: number, w: number, h: number) => {
    if (img && img.naturalWidth) {
      const m = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - m) / 2, sy = (img.naturalHeight - m) / 2;
      A.drawImage(img, sx, sy, m, m, x, y, w, h);
    } else {
      const h0 = hash(id), rr = rng(h0);
      A.fillStyle = placeholderCols[h0 % placeholderCols.length]; A.fillRect(x, y, w, h);
      for (let i = 0; i < 4; i++) { A.fillStyle = `rgba(255,255,255,${0.18 + rr() * 0.2})`; A.beginPath(); A.ellipse(x + rr() * w, y + rr() * h, 6 + rr() * w * 0.2, 3 + rr() * h * 0.1, rr() * 3, 0, TAU); A.fill(); }
    }
  };
  function ring(cx: number, cy: number, r: number, seed: number, wide: boolean) {
    // the dry-brush ring (the recipe is shared with the compact sheet: lib/bluena/shelfStyle.ts)
    A.lineCap = 'round';
    for (const st of ringStrokes(seed, wide)) { A.strokeStyle = st.color; A.lineWidth = st.w; A.beginPath(); A.arc(cx, cy, r + st.off, st.a0, st.a1); A.stroke(); }
    const th = o.theme;
    if (th?.ring.inner) { A.strokeStyle = th.ring.inner; A.lineWidth = th.ring.innerW; A.setLineDash([]); A.beginPath(); A.arc(cx, cy, r - 4, 0, TAU); A.stroke(); }
    if (th?.ring.gold) { A.strokeStyle = th.ring.gold; A.lineWidth = th.ring.goldW; A.beginPath(); A.arc(cx, cy, r + 9.5, 0, TAU); A.stroke(); A.lineWidth = 1; A.strokeStyle = 'rgba(255,240,200,0.6)'; A.beginPath(); A.arc(cx, cy, r + 8, 0, TAU); A.stroke(); } // a matte gold hairline outside the cream ring (the double ring)
  }
  function paintCell(c: number, item: BrowseItem, imgs: (HTMLImageElement | null)[], ed: boolean) {
    const x0 = (c % COLS) * S, y0 = Math.floor(c / COLS) * S, cx = x0 + S / 2, cy = y0 + S / 2;
    A.clearRect(x0, y0, S, S);
    // the soft dark backing (contrast against the glass and the sky)
    const g = FEATHER ? A.createRadialGradient(cx, cy + S * 0.04, S * 0.08, cx, cy + S * 0.04, S * 0.5) : A.createRadialGradient(cx, cy, S * 0.3, cx, cy, S * 0.5);
    if (FEATHER) { g.addColorStop(0, 'rgba(2,2,12,0.62)'); g.addColorStop(0.55, 'rgba(2,2,12,0.5)'); g.addColorStop(0.8, 'rgba(2,2,12,0.18)'); g.addColorStop(1, 'rgba(2,2,12,0)'); } // a soft dark feather (1.6x the picture), slightly below it
    else { g.addColorStop(0, 'rgba(14,16,50,0.66)'); g.addColorStop(0.72, 'rgba(14,16,50,0.5)'); g.addColorStop(1, 'rgba(14,16,50,0)'); }
    A.fillStyle = g; A.beginPath(); A.arc(cx, cy, S * 0.5, 0, TAU); A.fill();
    // the picture, centre-cropped to the circle; a bundle = a collage of up to four members with thin cream seams
    const r = FEATHER ? S * 0.3 : S * 0.375; // feather mode: the circle is smaller inside the cell, the quad is drawn bigger
    A.save(); A.beginPath(); A.arc(cx, cy, r, 0, TAU); A.clip();
    if (item.kind === 'bundle') {
      const ms = collageOf(item), n = Math.max(1, ms.length), L = cx - r, T = cy - r, D2 = r * 2, h = r;
      if (n === 1) drawCover(imgs[0], ms[0]?.id ?? item.id, L, T, D2, D2);
      else if (n === 2) { drawCover(imgs[0], ms[0].id, L, T, h, D2); drawCover(imgs[1], ms[1].id, cx, T, h, D2); }
      else if (n === 3) { drawCover(imgs[0], ms[0].id, L, T, h, D2); drawCover(imgs[1], ms[1].id, cx, T, h, h); drawCover(imgs[2], ms[2].id, cx, cy, h, h); }
      else { drawCover(imgs[0], ms[0].id, L, T, h, h); drawCover(imgs[1], ms[1].id, cx, T, h, h); drawCover(imgs[2], ms[2].id, L, cy, h, h); drawCover(imgs[3], ms[3].id, cx, cy, h, h); }
      A.strokeStyle = 'rgba(250,243,224,0.95)'; A.lineWidth = 3;
      if (n > 1) { A.beginPath(); A.moveTo(cx, T); A.lineTo(cx, T + D2); A.stroke(); }
      if (n > 2) { A.beginPath(); A.moveTo(n === 3 ? cx : L, cy); A.lineTo(L + D2, cy); A.stroke(); }
    } else drawCover(imgs[0], item.id, cx - r, cy - r, r * 2, r * 2);
    A.restore();
    if (!FEATHER) ring(cx, cy, r, ringSeed(item.id), item.kind === 'bundle');
    const bx = cx + Math.cos(BADGE.angle) * (r + 2), by = cy + Math.sin(BADGE.angle) * (r + 2), br = S * BADGE.cellShare;
    const disc = (x: number, y: number, rad: number) => { A.fillStyle = SHELF_COLORS.cream; A.beginPath(); A.arc(x, y, rad, 0, TAU); A.fill(); A.strokeStyle = TAG.outline; A.lineWidth = 2.2; A.stroke(); A.strokeStyle = SHELF_COLORS.badgeLine; A.lineWidth = 1; A.beginPath(); A.arc(x, y, rad - 3, 0, TAU); A.stroke(); };
    if (item.kind === 'song') {
      // the music note badge: a cream disc with a brush outline and a painted note (the recipe is shared with the sheet: shelfStyle NOTE)
      disc(bx, by, br);
      A.save(); A.translate(bx, by); A.scale(NOTE.scale, NOTE.scale);
      A.fillStyle = SHELF_COLORS.badgeInk; A.strokeStyle = SHELF_COLORS.badgeInk; A.lineWidth = 2.6; A.lineCap = 'round';
      A.beginPath(); A.ellipse(NOTE.head.cx, NOTE.head.cy, NOTE.head.rx, NOTE.head.ry, NOTE.head.rot, 0, TAU); A.fill();
      A.stroke(new Path2D(NOTE.stem));
      A.restore();
    } else if (item.kind === 'bundle') {
      // the stack mark: two cream discs under one, a few lines
      const fl = item.id === colId ? -1 : 1; // an open bundle shows its stack mark flipped
      for (const [dx, dy, a] of [[5 * fl, -5 * fl, 0.7], [2.5 * fl, -2.5 * fl, 0.85], [0, 0, 1]] as const) { A.fillStyle = `rgba(246,236,210,${a})`; A.strokeStyle = TAG.outline; A.lineWidth = 2; A.beginPath(); A.arc(bx + dx, by + dy, br * 0.86, 0, TAU); A.fill(); A.stroke(); }
      A.strokeStyle = SHELF_COLORS.badgeInk; A.lineWidth = 2.8; A.lineCap = 'round';
      A.beginPath(); A.moveTo(bx - 5, by - 2.5); A.lineTo(bx + 5, by - 2.5); A.moveTo(bx - 5, by + 3.5); A.lineTo(bx + 5, by + 3.5); A.stroke();
    }
    if (item.kind === 'bundle' && item.id === colId) { A.strokeStyle = o.pl ? PL.champagne : '#ffd67a'; A.lineWidth = o.pl ? 2 : 6; A.lineCap = 'round'; A.setLineDash(o.pl ? [] : [30, 9, 14, 11]); A.beginPath(); A.arc(cx, cy, r + 11, 0, TAU); A.stroke(); A.setLineDash([]); }
    if (item.vmark !== undefined) {
      // the hand-lettered 'V3' mark (lower left): a small tilted cream tag
      const vx = cx + Math.cos(VTAG.angle) * (r + 4), vy = cy + Math.sin(VTAG.angle) * (r + 4);
      A.save(); A.translate(vx, vy); A.rotate(VTAG.tilt);
      A.beginPath(); A.roundRect(-VTAG.w / 2, -VTAG.h / 2, VTAG.w, VTAG.h, VTAG.r); A.fillStyle = SHELF_COLORS.cream; A.fill(); A.strokeStyle = TAG.outline; A.lineWidth = 2.2; A.stroke();
      A.fillStyle = SHELF_COLORS.badgeInk; A.font = `${VTAG.font} ${VTAG.size}px ${LETTER_FONT}`; A.textAlign = 'center'; A.textBaseline = 'middle'; A.fillText(`V${item.vmark}`, 0, 1.5);
      A.restore();
    }
    if (item.kind !== 'bundle' && !ed) {
      // the tiny marks (shared with the compact sheet): where it came from (a planet disc on top) and whether it is yours (a gold star at the bottom)
      const mr = MARKS.r, off = r + 1;
      if (item.planet) { const px = cx + Math.cos(MARKS.planetAngle) * off, py = cy + Math.sin(MARKS.planetAngle) * off; A.save(); A.lineWidth = 2; planetIcon(A, item.planet, px, py, mr); A.restore(); }
    }
    if (item.id === freshId && performance.now() < freshUntil) {
      // a brush swirl round the new bundle
      A.strokeStyle = 'rgba(190,184,250,0.95)'; A.lineWidth = 5; A.lineCap = 'round';
      A.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = -1 + t * 9, rad = r * (1.02 + t * 0.2); A.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } A.stroke();
    }
    if (ed) {
      // the small 'move' affordance (four brushed arrows in a cream disc) at the upper left of the ring
      const mx = cx + Math.cos(3.93) * (r + 3), my = cy + Math.sin(3.93) * (r + 3), mr = S * 0.075;
      A.fillStyle = '#f6ecd2'; A.beginPath(); A.arc(mx, my, mr, 0, TAU); A.fill();
      A.strokeStyle = '#5a4a7a'; A.lineWidth = 2.2; A.lineCap = 'round'; A.lineJoin = 'round';
      A.beginPath(); A.moveTo(mx - 8, my); A.lineTo(mx + 8, my); A.moveTo(mx, my - 8); A.lineTo(mx, my + 8);
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { A.moveTo(mx + ax * 8 - (ax ? ax * 3 : 3), my + ay * 8 - (ay ? ay * 3 : 3)); A.lineTo(mx + ax * 8, my + ay * 8); A.lineTo(mx + ax * 8 - (ax ? ax * 3 : -3), my + ay * 8 - (ay ? ay * 3 : -3)); }
      A.stroke();
    }
    atlasDirty = true;
  }
  /** the empty folder's slot: a dashed brush ring with a small plus */
  function paintEmpty(c: number, quiet = false) {
    const x0 = (c % COLS) * S, y0 = Math.floor(c / COLS) * S, cx = x0 + S / 2, cy = y0 + S / 2, r = FEATHER ? S * 0.3 : S * 0.375;
    A.clearRect(x0, y0, S, S);
    if (FEATHER) {
      // the planetarium look: a thin champagne dashed hairline circle; a fixed row with no works yet (a planet view) is only a quiet circle, a user folder to drop into keeps its small plus
      A.fillStyle = 'rgba(2,2,12,0.35)'; A.beginPath(); A.arc(cx, cy, r, 0, TAU); A.fill();
      A.strokeStyle = quiet ? 'rgba(216,191,138,0.4)' : 'rgba(216,191,138,0.75)'; A.lineWidth = 2; A.lineCap = 'round'; A.setLineDash([9, 9]); A.beginPath(); A.arc(cx, cy, r, 0, TAU); A.stroke(); A.setLineDash([]);
      if (!quiet) { A.lineWidth = 2.4; A.beginPath(); A.moveTo(cx - 14, cy); A.lineTo(cx + 14, cy); A.moveTo(cx, cy - 14); A.lineTo(cx, cy + 14); A.stroke(); }
      atlasDirty = true; return;
    }
    A.fillStyle = 'rgba(14,16,50,0.35)'; A.beginPath(); A.arc(cx, cy, r, 0, TAU); A.fill();
    A.strokeStyle = 'rgba(246,236,210,0.8)'; A.lineWidth = 5; A.lineCap = 'round'; A.setLineDash([16, 12]); A.beginPath(); A.arc(cx, cy, r, 0, TAU); A.stroke(); A.setLineDash([]);
    A.lineWidth = 6; A.beginPath(); A.moveTo(cx - 16, cy); A.lineTo(cx + 16, cy); A.moveTo(cx, cy - 16); A.lineTo(cx, cy + 16); A.stroke();
    atlasDirty = true;
  }
  let atlasDirty = false;

  // ---- label tabs ----
  function planetIcon(g: CanvasRenderingContext2D, planet: string, x: number, y: number, r: number) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
    const base = PLANET_BASE;
    g.fillStyle = base[planet] ?? '#cfc8e6'; g.fillRect(x - r, y - r, r * 2, r * 2);
    if (planet === 'jupiter' || planet === 'saturn') { g.fillStyle = 'rgba(176,112,72,0.55)'; for (const k of [-0.45, -0.05, 0.38]) g.fillRect(x - r, y + k * r - 3, r * 2, 6 + (k > 0 ? 2 : 0)); }
    else if (planet === 'mercury') { g.fillStyle = 'rgba(110,122,160,0.55)'; for (const [dx, dy, rr] of [[-0.35, -0.2, 0.2], [0.3, 0.2, 0.26], [-0.1, 0.5, 0.14]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, TAU); g.fill(); } }
    else if (planet === 'mars') { g.fillStyle = 'rgba(150,64,44,0.5)'; g.beginPath(); g.ellipse(x - r * 0.2, y + r * 0.1, r * 0.5, r * 0.22, 0.3, 0, TAU); g.fill(); }
    g.restore();
    g.strokeStyle = '#7a5e44'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    if (planet === 'own') { g.fillStyle = '#c9892f'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -1.5708 + i * 0.6283, rr = i % 2 ? r * 0.28 : r * 0.62; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
    if (planet === 'folder') { g.fillStyle = '#6a5aa8'; g.beginPath(); g.roundRect(x - r * 0.55, y - r * 0.3, r * 1.1, r * 0.8, 4); g.fill(); g.beginPath(); g.roundRect(x - r * 0.55, y - r * 0.5, r * 0.5, r * 0.3, 3); g.fill(); }
  }
  /** the kind icon of a label: the Bluena cloud mark (Bati row), the painted pebble (user rows) or a planet disc (shared recipes: shelfStyle CLOUD_MARK / PEBBLE) */
  function kindIcon(g: CanvasRenderingContext2D, planet: string, x: number, y: number, r: number) {
    if (planet === 'bati') {
      const k = (r * 2.3) / 40; g.save(); g.translate(x - 20 * k, y - 20 * k); g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round';
      const cl = new Path2D(CLOUD_MARK.cloud); g.fillStyle = CLOUD_MARK.cloudFill; g.fill(cl); g.strokeStyle = CLOUD_MARK.ink; g.lineWidth = 2.4; g.stroke(cl);
      g.strokeStyle = CLOUD_MARK.swishCol; g.lineWidth = 2; g.stroke(new Path2D(CLOUD_MARK.swish));
      g.beginPath(); g.arc(CLOUD_MARK.orb.cx, CLOUD_MARK.orb.cy, CLOUD_MARK.orb.r, 0, TAU); g.fillStyle = CLOUD_MARK.orbFill; g.fill(); g.strokeStyle = CLOUD_MARK.ink; g.lineWidth = 2.4; g.stroke();
      g.restore(); return;
    }
    if (planet === 'planets') {
      const k = r / 12; g.save(); g.translate(x, y); g.scale(k, k);
      for (const [dx, dy, rr, pl] of [[-4.5, 3.5, 6.2, 'mercury'], [4.6, 3, 5.6, 'mars'], [0, -3.2, 7.4, 'jupiter']] as const) { g.beginPath(); g.arc(dx, dy, rr, 0, TAU); g.fillStyle = PLANET_BASE[pl]; g.fill(); g.strokeStyle = '#7a5e44'; g.lineWidth = 1.6; g.stroke(); }
      g.restore(); return;
    }
    if (planet === 'folder') {
      const k = r / 11; g.save(); g.translate(x, y); g.scale(k, k); g.lineJoin = 'round';
      const pb = new Path2D(PEBBLE.d); g.fillStyle = PEBBLE.fill; g.fill(pb); g.strokeStyle = TAG.outline; g.lineWidth = 1.8; g.stroke(pb);
      g.fillStyle = PEBBLE.ink; g.fill(new Path2D(PEBBLE.tab)); g.restore(); return;
    }
    planetIcon(g, planet, x, y, r);
  }
  /** planetarium label: no tag; centred tracked caps (English, first), the Japanese tiny and quiet below, one champagne hairline between and a soft dark feather behind for legibility */
  function paintPlLabel(slot: number, f: BrowseFolder, t: TypeSet) {
    const y0 = slot * LH, cx = LW / 2, nm = rowName(f.id, f.title);
    const bg = L.createRadialGradient(cx, y0 + LH / 2, 4, cx, y0 + LH / 2, LW * 0.5); bg.addColorStop(0, 'rgba(3,3,14,.55)'); bg.addColorStop(1, 'rgba(3,3,14,0)');
    L.save(); L.translate(0, y0); L.scale(1, 0.36); L.translate(0, (LH * 0.5) / 0.36 - LH * 0.5); L.fillStyle = bg; L.fillRect(0, -LH * 3, LW, LH * 6); L.restore();
    L.save(); L.beginPath(); L.rect(0, y0, LW, LH); L.clip(); L.textBaseline = 'middle'; L.textAlign = 'left';
    const draw = (txt: string, y: number, size: number, font: string, col: string, track: number) => {
      L.font = font.replace('SIZE', String(size)); L.fillStyle = col;
      const chars = [...txt], gaps = size * track; let w = 0; for (const c of chars) w += L.measureText(c).width + gaps; w -= gaps;
      const avail = LW - 70; const k = w > avail ? avail / w : 1; let x = cx - (w * k) / 2;
      L.save(); L.translate(x, y); L.scale(k, 1); x = 0; for (const c of chars) { L.fillText(c, x, 0); x += L.measureText(c).width + gaps; } L.restore();
    };
    const hasEn = !!nm.en;
    if (hasEn) draw(nm.en, y0 + 38, 46, `${t.titleWeight} SIZEpx ${t.title}`, PL.ivory, 0.3);
    L.fillStyle = PL.champagne; L.globalAlpha *= 0.9; L.fillRect(cx - 80, y0 + (hasEn ? 66 : 60), 160, 1.6); L.globalAlpha = f.dim ? 0.42 : 1;
    draw(nm.ja, y0 + (hasEn ? 94 : 36), hasEn ? 27 : 40, `${t.jaWeight} SIZEpx ${t.ja}`, hasEn ? PL.quiet : PL.ivory2, 0.32);
    L.restore();
  }
  function paintLabel(slot: number, f: BrowseFolder) {
    // a hand-cut paper tag: wobbling dry-brush outline, soft shadow, paper speckle and streaks, a painted kind icon and the title in the hand-lettered face
    const y0 = slot * LH, seed = hash(f.id), rr = rng(seed ^ 0x51ed270b);
    L.clearRect(0, y0, LW, LH);
    L.globalAlpha = f.dim ? 0.42 : 1; // an empty folder in a planet view's edit mode is dimmed
    if (o.pl) { paintPlLabel(slot, f, o.pl); L.globalAlpha = 1; labDirty = true; return; }
    const tw = LW - 30, th = LH - 38, LT = o.theme?.label, shape = LT?.shape ?? 'paper';
    const path = shape === 'plaque' ? (() => { const q = new Path2D(); q.roundRect(0, 0, tw, th, 14); return q; })() : new Path2D(smoothPath(tagOutline(seed, tw, th, 34, shape === 'deckle' ? 3.4 : shape === 'scallop' ? 3.2 : 1.8, shape === 'deckle' ? 5 : shape === 'scallop' ? 13 : 7)));
    const paper = LT?.paper ?? TAG.paper, paper2 = LT?.paper2 ?? TAG.paper2, edge = LT?.outline ?? TAG.outline;
    L.save(); L.translate(14, y0 + 12); L.lineJoin = 'round'; L.lineCap = 'round';
    L.save(); L.translate(3, 6); L.fillStyle = TAG.shadow; L.fill(path); L.restore();
    const gr = L.createLinearGradient(0, 0, 0, th); gr.addColorStop(0, paper); gr.addColorStop(1, paper2);
    L.fillStyle = gr; L.fill(path);
    L.save(); L.clip(path);
    L.fillStyle = TAG.speck; for (let i = 0; i < 46; i++) { L.beginPath(); L.arc(rr() * tw, rr() * th, 0.8 + rr() * 1.6, 0, TAU); L.fill(); }
    if (shape !== 'plaque') { L.strokeStyle = 'rgba(122,94,68,0.22)'; L.lineWidth = 2; for (let i = 0; i < 7; i++) { const yy = 6 + rr() * (th - 12), xx = rr() * tw * 0.5; L.beginPath(); L.moveTo(xx, yy); L.lineTo(xx + 40 + rr() * 120, yy + (rr() - 0.5) * 3); L.stroke(); } }
    L.restore();
    if (shape === 'plaque') {
      // an engraved brass-and-cream plaque: a brass frame, a thin engraved line inside, four small rivets
      L.strokeStyle = LT!.accent; L.lineWidth = 9; L.stroke(path);
      L.strokeStyle = edge; L.lineWidth = 2.2; L.stroke(path);
      L.strokeStyle = 'rgba(58,42,18,0.45)'; L.lineWidth = 1.6; const ip = new Path2D(); ip.roundRect(9, 9, tw - 18, th - 18, 8); L.stroke(ip);
      for (const [rx, ry] of [[16, 16], [tw - 16, 16], [16, th - 16], [tw - 16, th - 16]]) { L.fillStyle = LT!.accent; L.beginPath(); L.arc(rx, ry, 4, 0, TAU); L.fill(); L.strokeStyle = edge; L.lineWidth = 1.2; L.stroke(); }
    } else {
      L.strokeStyle = shape === 'scallop' ? LT!.accent : edge; L.lineWidth = shape === 'deckle' ? 2.6 : shape === 'scallop' ? 5 : 4.2; L.stroke(path);
      if (shape === 'paper') { L.save(); L.translate(tw / 2, th / 2); L.scale((tw - 14) / tw, (th - 12) / th); L.translate(-tw / 2, -th / 2); L.strokeStyle = 'rgba(91,70,48,0.42)'; L.lineWidth = 1.6; L.setLineDash([20, 7, 6, 10]); L.stroke(path); L.setLineDash([]); L.restore(); }
      if (shape === 'scallop') { L.strokeStyle = edge; L.lineWidth = 1.6; L.stroke(path); }
    }
    kindIcon(L, f.planet, 52, th / 2, 25);
    const x0 = 94, avail = tw - x0 - 26; let fs = 58;
    L.fillStyle = o.theme?.label.ink ?? TAG.outline; L.textBaseline = 'middle'; L.textAlign = 'left';
    L.font = `700 ${fs}px ${LETTER_FONT}`;
    const wd = L.measureText(f.title).width; if (wd > avail) { fs = Math.max(30, Math.floor((fs * avail) / wd)); L.font = `700 ${fs}px ${LETTER_FONT}`; }
    L.fillText(f.title, x0, th / 2 + 3, avail);
    L.restore();
    L.globalAlpha = 1;
    labDirty = true;
  }
  let labDirty = false;
  const labSlotF = new Int16Array(4).fill(-1);

  // ---- images (lazy, LRU of 24) ----
  const imgs = new Map<string, HTMLImageElement>();
  const asked = new Set<string>();
  let pending = 0;
  const getImg = (url: string | undefined): HTMLImageElement | null => {
    if (!url) return null;
    const hit = imgs.get(url);
    if (hit) { imgs.delete(url); imgs.set(url, hit); return hit; }
    if (!asked.has(url)) {
      asked.add(url); pending++;
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => { pending--; imgs.set(url, im); asked.delete(url); if (imgs.size > 24) { const k = imgs.keys().next().value as string; const old = imgs.get(k); if (old) old.src = ''; imgs.delete(k); } };
      im.onerror = () => { pending--; asked.delete(url); };
      im.src = url;
    }
    return null;
  };

  // ---- view / scale ----
  const dropOf = (w: number, h: number) => (typeof o.rowDrop === 'function' ? o.rowDrop(w, h) : o.rowDrop ?? 0);
  let VW = 1180, VH = 820, rowEl: number = BROWSE.rowEl - dropOf(1180, 820);
  const FOV_V = 56;
  let vs = 1;
  const setView = (w: number, h: number) => {
    VW = w; VH = h; rowEl = rowElFor(w, h) - dropOf(w, h);
    const hf = (2 * Math.atan(Math.tan((FOV_V * DEG) / 2) * (w / Math.max(1, h)))) / DEG;
    vs = viewScale(hf);
    dirty = true;
  };
  let dirty = true;
  let T = 0; // the clock (seconds) for the edit wiggle
  let dragCell = -1; // the cell being dragged (drawn faint while the ghost follows the finger)

  // ---- the layout: write every live quad (only while something moves) ----
  const layout = () => {
    used.fill(0); usedN = 0; labUsed[0] = labUsed[1] = labUsed[2] = labUsed[3] = false;
    const rs = rowsOf(st.f, st.n);
    const fr = Math.round(st.f); let shN = 0; liftBusy = false;
    const step = rowStepFor(vs);
    const wig = edit && !o.reduced;
    for (let r = rs.from; r <= rs.to; r++) {
      const rp = rowPose(r - st.f, rowEl, step);
      if (rp.alpha < 0.01) continue;
      const ea = entOn ? rowK(entT, r - fr, o.reduced) : 1, ra = rp.alpha * ea, rel = rp.el - (o.reduced ? 0 : (1 - ea) * CINEMA.riseDeg);
      const items = view[r].items, n = items.length;
      if (n === 0) {
        // an empty user folder: one dashed slot to drop into
        itemPose(0, rel, rp.s * vs, pose);
        const c = cellOf(r, 0);
        used[c] = 1; usedN++; cellA[c] = ra;
        cellF[c] = r; cellI[c] = -1;
        const ek = view[r].kind === 'smart' ? '__empty_s' : '__empty'; if (cellId[c] !== ek) { cellId[c] = ek; cellS[c] = 0; }
        quad(pics, c, pose.x, pose.y, pose.size, pose.size, ra, c, 1);
      } else {
        const w = windowOf(st.x[r], n);
        for (let i = w.from; i <= w.to; i++) {
          itemPose(i - st.x[r], rel, rp.s * vs, pose);
          const a = pose.alpha * ra;
          const c = cellOf(r, i);
          if (a < 0.01) continue;
          used[c] = 1; usedN++; cellA[c] = a;
          cellF[c] = r; cellI[c] = i;
          const it = items[i], key = (it.ver ?? it.id) + (it.id === colId ? '|o' : ''), e = edit ? 1 : 0;
          if (cellId[c] !== key || cellE[c] !== e) { cellId[c] = key; cellE[c] = e; cellS[c] = 0; }
          const pop = it.id === freshId && performance.now() < freshUntil ? 1 + 0.22 * Math.sin(Math.min(1, (freshUntil - performance.now()) / 700) * 3.1416) : 1;
          // the soft lift of the focused thumbnail (planet space only): a slight scale-up and a deeper feathered shadow under it, no frame
          let lf = 0;
          if (FEATHER) {
            const tgt = r === fr && i === Math.round(st.x[r]) && !edit && dragCell < 0 ? 1 : 0;
            if (cellL[c] !== tgt) { cellL[c] = liftStep(cellL[c], tgt, curDt); liftBusy = true; }
            lf = o.reduced ? 0 : cellL[c];
          }
          const sz = pose.size * pop * (FEATHER ? 1.25 : 1) * (1 + LIFT.scale * lf);
          if (lf > 0.01 && shN < 2) { quad(shd, shN++, pose.x, pose.y - pose.size * 0.06 * lf, sz * 1.16, sz * 1.16, a * LIFT.shadow * lf, -1, 1); }
          quad(pics, c, pose.x, pose.y, sz, sz, c === dragCell ? a * 0.25 : a, c, 0.62 + 0.38 * a, wig ? 0.05 * Math.sin(T * 9 + c * 1.7) : 0);
        }
      }
      const ls = r % 4, B = BROWSE.size * rp.s * vs;
      labUsed[ls] = true;
      if (labSlotF[ls] !== r || labT[ls] !== view[r].title + (view[r].dim ? '|dim' : '')) { labSlotF[ls] = r; labT[ls] = view[r].title + (view[r].dim ? '|dim' : ''); paintLabel(ls, view[r]); }
      const lsz = (0.84 + 0.16 * rp.s) * vs; // far rows keep their label a little bigger so it stays legible in perspective
      quad(labs, ls, 0, rel + B * 0.5 + 3.8 * rp.s * vs + 1.8, 28 * lsz, 5.6 * lsz, o.soloLabel ? ra * (1 - sstepD(0.3, 0.75, Math.abs(r - st.f))) : ra, -1, 1);
      const j = ls * 6; labCtr[j] = ctrX; labCtr[j + 1] = ctrY; labCtr[j + 2] = ctrZ; labCtr[j + 3] = ctrRx; labCtr[j + 4] = ctrRy; labCtr[j + 5] = ctrRz;
    }
    for (let c = 0; c < N_CELLS; c++) if (!used[c]) { hide(pics, c); cellL[c] = 0; }
    for (let q = shN; q < 2; q++) hide(shd, q);
    for (let q = 0; q < 4; q++) if (!labUsed[q]) hide(labs, q);
    (shd.g.attributes.position as THREE.BufferAttribute).needsUpdate = true; (shd.g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (pics.g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (pics.g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (labs.g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (labs.g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    dirty = false;
  };
  /** fill the cells whose item changed (or whose picture just arrived): at most `budget` per call */
  const imgBuf: (HTMLImageElement | null)[] = [null, null, null, null];
  const fill = (budget: number): boolean => {
    let more = false;
    for (let c = 0; c < N_CELLS; c++) {
      if (!used[c] || cellS[c] === 2) continue;
      const f = view[cellF[c]];
      if (!f) continue;
      if (cellI[c] < 0) { if (cellS[c] === 0 && budget > 0) { paintEmpty(c, f.kind === 'smart'); cellS[c] = 2; budget--; } continue; }
      const it = f.items[cellI[c]];
      if (!it) continue;
      let ready = true, any = false;
      if (it.kind === 'bundle') { const ms = collageOf(it); for (let k = 0; k < 4; k++) { imgBuf[k] = k < ms.length ? getImg(ms[k].imageUrl) : null; if (k < ms.length) { any = any || !!imgBuf[k]; ready = ready && !!imgBuf[k]; } } }
      else { imgBuf[0] = getImg(it.imageUrl); ready = any = !!imgBuf[0]; }
      if (cellS[c] === 0 || (cellS[c] === 1 && ready) || (cellS[c] === 1 && any && it.kind === 'bundle' && false)) {
        if (budget <= 0) { more = true; continue; }
        paintCell(c, it, imgBuf, edit);
        cellS[c] = ready ? 2 : 1; budget--;
      }
      if (cellS[c] === 1) more = true;
    }
    return more || pending > 0;
  };

  // ---- the library: rebuild the rows after any change, keeping each folder's place ----
  const focusId = () => view[Math.max(0, Math.min(view.length - 1, Math.round(st.tf)))]?.id ?? '';
  const emitUi = () => { o.onEvent({ type: 'ui', ui: ui() }); };
  const ui = (): BrowseUi => {
    const fi = Math.max(0, Math.min(view.length - 1, Math.round(st.tf))), f = view[fi];
    const lf = view[fi];
    const bt = openB ? (lib.folders.find((x) => x.id === openB!.folder)?.items.find((e) => e.t === 'bundle' && e.id === openB!.bundle) as { title?: string } | undefined)?.title : undefined;
    const now = performance.now();
    return { edit, mode: copyMode, undoAt: canUndo(undo, now) ? now + undoLeft(undo, now) : 0, inBundle: openB ? bt ?? 'まとめ' : null, focus: { index: fi, id: f?.id ?? '', title: f?.title ?? '', user: lf?.kind === 'user', empty: !!f && f.items.length === 0, count: f?.items.length ?? 0 }, toast };
  };
  function rebuild(focusTo?: string) {
    const prevX = new Map(view.map((f, i) => [f.id, st.tx[i]]));
    const prevFocus = focusTo ?? focusId();
    if (openB) {
      const f = lib.folders.find((x) => x.id === openB!.folder);
      if (!f || !entriesOf(lib, f).some((e) => e.t === 'bundle' && e.id === openB!.bundle)) openB = null;
    }
    view = buildView(openB);
    st = newState(view.map((f) => f.items.length));
    view.forEach((f, i) => { const x = Math.max(0, Math.min(Math.max(0, f.items.length - 1), prevX.get(f.id) ?? 0)); st.x[i] = st.tx[i] = x; });
    const fi0 = view.findIndex((f) => f.id === prevFocus), fi = fi0 >= 0 ? fi0 : view.length - 1;
    st.f = st.tf = fi;
    cellId.fill(''); cellS.fill(0); cellF.fill(-1); cellI.fill(-1); labSlotF.fill(-1);
    dirty = true;
    layout();
    fill(N_CELLS);
    emitUi();
  }
  const say = (t: string) => { toast = t; emitUi(); toast = ''; };
  /** apply an op result: remember the previous library for the one-step undo */
  const commit = (res: { lib: CollectionSource; ok: boolean; reason?: string }, focusTo?: string, fresh = ''): boolean => {
    if (!res.ok) { say(res.reason === 'smart' ? 'そこにはいれられません' : res.reason === 'full' ? 'まとめはいっぱいです' : res.reason === 'dup' ? 'もう はいっています' : res.reason === 'folderFull' ? 'このフォルダは いっぱいです' : res.reason === 'folderLimit' ? 'フォルダが いっぱいです' : ''); return false; }
    undo = pushUndo(lib, performance.now());
    const before = lib;
    lib = res.lib;
    o.onLibrary?.(before, lib);
    if (fresh) { freshId = fresh; freshUntil = performance.now() + 700; }
    rebuild(focusTo);
    return true;
  };

  // ---- the focus / input ----
  let open = false;
  const rate = o.reduced ? 0 : o.light ? 16 : 11;
  type Hit = { c: number; row: number; idx: number };
  type Drag = { x0: number; y0: number; t0: number; mode: '' | 'h' | 'v' | 'item'; xs: number; fs: number; row: number; lx: number; ly: number; lt: number; vx: number; vy: number; hit: Hit | null };
  let drag: Drag | null = null;
  let lpTimer = 0;
  let ghost: HTMLDivElement | null = null;
  const focused = () => { const fi = focusFolder(st), ii = focusIndex(st); return { folder: view[fi], item: view[fi].items[ii], fi, ii }; };
  const emitFocus = () => o.onEvent({ type: 'focus', folder: focusFolder(st), index: focusIndex(st) });
  /** the live cell under a point (client px of the canvas), with its normalised distance; items only unless `empty` */
  const cellAt = (x: number, y: number, empty = false): { c: number; d: number } | null => {
    let best = -1, bd = 1e9;
    for (let c = 0; c < N_CELLS; c++) {
      if (!used[c] || cellA[c] < 0.25) continue;
      if (cellI[c] < 0 && !empty) continue;
      const j = c * 6;
      const p = o.project(ctr[j], ctr[j + 1], ctr[j + 2]);
      if (p.z > 1) continue;
      const q = o.project(ctr[j] + ctr[j + 3], ctr[j + 1] + ctr[j + 4], ctr[j + 2] + ctr[j + 5]);
      const rad = Math.hypot(q.x - p.x, q.y - p.y) * 0.95;
      const d = Math.hypot(x - p.x, y - p.y) / Math.max(1, rad);
      if (d < 1 && d < bd) { bd = d; best = c; }
    }
    return best < 0 ? null : { c: best, d: bd };
  };
  const hitTest = (x: number, y: number): Hit | null => { const h = cellAt(x, y); return h ? { c: h.c, row: cellF[h.c], idx: cellI[h.c] } : null; };
  /** the folder label under a point (its quad is a wide tab) */
  const labelAt = (x: number, y: number): number => {
    for (let q = 0; q < 4; q++) {
      if (!labUsed[q]) continue;
      const j = q * 6, p = o.project(labCtr[j], labCtr[j + 1], labCtr[j + 2]);
      if (p.z > 1) continue;
      const e = o.project(labCtr[j] + labCtr[j + 3], labCtr[j + 1] + labCtr[j + 4], labCtr[j + 2] + labCtr[j + 5]);
      const hw = Math.hypot(e.x - p.x, e.y - p.y);
      if (Math.abs(x - p.x) < hw && Math.abs(y - p.y) < hw * 0.27) return labSlotF[q];
    }
    return -1;
  };
  let colId = '', skipTap = false;
  /** tell the host to unfold the column of the bundle in cell `c` (its icon's screen circle) */
  const emitBundle = (row: number, c: number) => {
    const j = c * 6, p = o.project(ctr[j], ctr[j + 1], ctr[j + 2]), q = o.project(ctr[j] + ctr[j + 3], ctr[j + 1] + ctr[j + 4], ctr[j + 2] + ctr[j + 5]);
    const rr = Math.hypot(q.x - p.x, q.y - p.y) * 0.75; // the thumbnail circle is 75 % of the cell's half size
    const item = view[row].items[cellI[c]];
    if (item) o.onEvent({ type: 'bundle', folder: view[row], item, rect: { x: p.x - rr, y: p.y - rr, size: rr * 2 } });
  };
  const cellOfItem = (row: number, idx: number) => { for (let c = 0; c < N_CELLS; c++) if (used[c] && cellF[c] === row && cellI[c] === idx) return c; return -1; };
  let bundleBack: { folder: string; x: number } | null = null;
  const closeBundle = () => {
    if (!openB) return;
    const back = bundleBack; openB = null; rebuild(back?.folder);
    const r = view.findIndex((f) => f.id === back?.folder);
    if (r >= 0 && back) { st.x[r] = st.tx[r] = Math.max(0, Math.min(view[r].items.length - 1, back.x)); }
    bundleBack = null; dirty = true; emitUi();
  };
  const setEdit = (b: boolean) => {
    if (edit === b) return;
    edit = b; cellS.fill(0); dirty = true; fill(N_CELLS);
    if (!b) { endGhost(); dragCell = -1; }
    if (planetId !== MOON) rebuild(focusId()); // the hidden empty folders appear (dimmed) in edit mode and go again after it
    emitUi();
  };
  const tapAt = (x: number, y: number) => {
    const h = hitTest(x, y);
    if (!h) return;
    const front = h.row === focusFolder(st) && h.idx === Math.round(st.x[h.row]);
    const it = view[h.row].items[h.idx];
    if (it?.kind === 'bundle') { emitBundle(h.row, h.c); return; }
    if (front && edit) return; // in edit mode a tap on a plain item does nothing (no big view while moving things around)
    const r = tapItem(st, h.row, h.idx);
    if (r === 'open') { const f = focused(); o.onEvent({ type: 'open', folder: f.folder, item: f.item }); }
    else if (r === 'moved') { o.onEvent({ type: 'moved' }); }
    dirty = true;
  };
  // ---- drag an item (edit mode): a round ghost follows the finger ----
  const startGhost = (it: BrowseItem, x: number, y: number) => {
    const g = document.createElement('div');
    const m = it.kind === 'bundle' ? it.members?.[0] : it;
    g.setAttribute('data-drag-ghost', '1');
    g.style.cssText = `position:absolute;left:0;top:0;width:112px;height:112px;margin:-56px 0 0 -56px;border-radius:50%;border:5px solid #f6ecd2;box-sizing:border-box;background:#d6c7ec center/cover no-repeat ${m?.imageUrl ? `url(${m.imageUrl})` : ''};pointer-events:none;z-index:24;box-shadow:0 6px 0 rgba(14,16,50,.35);transform:translate(${x}px,${y}px) scale(1.1)`;
    o.host.appendChild(g); ghost = g;
  };
  const moveGhost = (x: number, y: number, tone: string) => { if (ghost) { ghost.style.transform = `translate(${x}px,${y}px) scale(1.1)`; ghost.style.borderColor = tone; } };
  function endGhost() { ghost?.remove(); ghost = null; }
  type Drop = { kind: 'item'; row: number; idx: number } | { kind: 'row'; row: number } | { kind: 'none' };
  /** what is under the finger: an item (drop = bundle / add), a folder row (drop = place), or nothing */
  const dropAt = (x: number, y: number, skip: number): Drop => {
    const ys = [0, 0, 0, 0, 0, 0, 0, 0, 0], ns = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    let best = -1, bd = 1e9;
    for (let c = 0; c < N_CELLS; c++) {
      if (!used[c] || cellA[c] < 0.25) continue;
      const j = c * 6, p = o.project(ctr[j], ctr[j + 1], ctr[j + 2]);
      if (p.z > 1) continue;
      const r = cellF[c]; if (r >= 0 && r < 9) { ys[r] += p.y; ns[r]++; }
      if (c === skip || cellI[c] < 0) continue;
      const q = o.project(ctr[j] + ctr[j + 3], ctr[j + 1] + ctr[j + 4], ctr[j + 2] + ctr[j + 5]);
      const d = Math.hypot(x - p.x, y - p.y) / Math.max(1, Math.hypot(q.x - p.x, q.y - p.y) * 0.95);
      if (d < 1 && d < bd) { bd = d; best = c; }
    }
    if (best >= 0) return { kind: 'item', row: cellF[best], idx: cellI[best] };
    let br = -1, by = 1e9;
    for (let r = 0; r < 9; r++) if (ns[r]) { const dy = Math.abs(y - ys[r] / ns[r]); if (dy < by) { by = dy; br = r; } }
    const band = Math.max(70, 0.45 * pxPerFolder(VH, FOV_V, vs));
    return br >= 0 && by < band ? { kind: 'row', row: br } : { kind: 'none' };
  };
  const commitDrop = (src: Hit, tgt: Drop) => {
    const now = Date.now();
    const sf = view[src.row], si = sf.items[src.idx];
    if (!si) return;
    const inBundle = !!openB && sf.id === openB.folder;
    const from = { folder: sf.id, key: si.id, bundle: inBundle ? openB!.bundle : undefined };
    const move = copyMode === 'move';
    const place = (toRow: number) => commit(placeEntry(lib, { from: from.folder, key: from.key, to: view[toRow].id, mode: copyMode, now, fromBundle: from.bundle }), view[toRow].id);
    if (tgt.kind === 'none') { if (inBundle) commit(unbundle(lib, from.folder, from.bundle!, from.key), from.folder); return; }
    if (tgt.kind === 'row') { if (tgt.row !== src.row) place(tgt.row); return; }
    const ti = view[tgt.row].items[tgt.idx];
    if (!ti) return;
    if (tgt.row === src.row) {
      if (inBundle || ti.id === si.id) return;
      if (sf.kind === 'smart') { say('そこではまとめられません'); return; }
      const before = new Set(lib.folders.find((f) => f.id === sf.id)!.items.map((e) => (e.t === 'item' ? e.workId : e.id)));
      const res = makeBundle(lib, sf.id, si.id, ti.id, now);
      const nb = res.ok ? (res.lib.folders.find((f) => f.id === sf.id)!.items.find((e) => e.t === 'bundle' && !before.has(e.id)) ?? res.lib.folders.find((f) => f.id === sf.id)!.items.find((e) => e.t === 'bundle' && e.id === ti.id)) : null;
      commit(res, sf.id, nb && nb.t === 'bundle' ? nb.id : '');
      return;
    }
    if (view[tgt.row].kind === 'smart') { say('そこにはいれられません'); return; }
    if (ti.kind === 'bundle' && si.kind !== 'bundle') {
      let res = addToBundle(lib, view[tgt.row].id, ti.id, si.id);
      if (res.ok && move && sf.kind === 'user') res = from.bundle ? removeFromFolder(unbundle(res.lib, from.folder, from.bundle, from.key).lib, from.folder, from.key) : removeFromFolder(res.lib, from.folder, from.key);
      commit(res, view[tgt.row].id, ti.id);
      return;
    }
    place(tgt.row);
  };
  const down: DomeBrowser['down'] = (x, y, ts) => {
    if (open) return false;
    const f = focusFolder(st);
    drag = { x0: x, y0: y, t0: ts, mode: '', xs: st.x[f], fs: st.f, row: f, lx: x, ly: y, lt: ts, vx: 0, vy: 0, hit: edit ? hitTest(x, y) : null };
    st.tf = Math.round(st.f); // a finger down stops a slide in progress
    window.clearTimeout(lpTimer);
    lpTimer = window.setTimeout(() => {
      const d = drag; if (!d || d.mode) return;
      const lab = labelAt(d.x0, d.y0);
      if (lab >= 0) { drag = null; if (view[lab]?.kind === 'user') o.onEvent({ type: 'rename', folder: lab, title: view[lab].title }); else say('このフォルダのなまえは かえられません'); return; }
      const h = hitTest(d.x0, d.y0);
      if (h || edit) { if (!edit) setEdit(true); d.hit = hitTest(d.x0, d.y0); }
    }, 520);
    return true;
  };
  const move: DomeBrowser['move'] = (x, y, ts) => {
    const d = drag;
    if (!d) return false;
    const dx = x - d.x0, dy = y - d.y0;
    if (!d.mode && Math.hypot(dx, dy) > 10) {
      window.clearTimeout(lpTimer);
      if (edit && d.hit && view[d.hit.row]?.items[d.hit.idx]) {
        d.mode = 'item'; dragCell = d.hit.c; dirty = true;
        startGhost(view[d.hit.row].items[d.hit.idx], x, y);
      } else d.mode = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'h' : 'v';
      o.onEvent({ type: 'moved' });
    }
    const dt = Math.max(1, ts - d.lt);
    if (d.mode === 'item') {
      const t = dropAt(x, y, d.hit!.c);
      moveGhost(x, y, t.kind === 'item' ? '#bdb6fa' : t.kind === 'row' ? '#f6ecd2' : '#d9d2c0');
    } else if (d.mode === 'h') {
      const ppi = pxPerItem(VH, FOV_V, vs);
      const nx = rubber(d.xs - dx / ppi, st.counts[d.row]);
      d.vx = d.vx * 0.6 + 0.4 * (-((x - d.lx) / ppi) / (dt / 1000));
      st.x[d.row] = st.tx[d.row] = nx; dirty = true;
    } else if (d.mode === 'v') {
      d.vy = d.vy * 0.6 + 0.4 * ((y - d.ly) / dt);
      st.f = st.tf = Math.max(-0.35, Math.min(st.n - 0.65, d.fs - dy / pxPerFolder(VH, FOV_V, vs))); dirty = true;
    }
    d.lx = x; d.ly = y; d.lt = ts;
    return true;
  };
  const up: DomeBrowser['up'] = (x, y, ts, cancelled) => {
    const d = drag; drag = null;
    window.clearTimeout(lpTimer);
    if (!d) return false;
    const before = [focusFolder(st), focusIndex(st)];
    if (d.mode === 'item') {
      const hit = d.hit!; dragCell = -1; endGhost(); dirty = true;
      if (!cancelled) commitDrop(hit, dropAt(x, y, hit.c));
      return true;
    }
    if (cancelled) { st.tf = Math.round(st.f); st.tx[d.row] = Math.round(st.x[d.row]); }
    else if (!d.mode) { const sk = skipTap; skipTap = false; if (ts - d.t0 < 450 && !sk) tapAt(x, y); }
    else if (d.mode === 'h') st.tx[d.row] = snapItem(st.x[d.row], d.vx, st.counts[d.row]);
    else st.tf = snapFolder(Math.round(d.fs), y - d.y0, d.vy, st.n);
    dirty = true;
    if (before[0] !== Math.round(st.tf) || before[1] !== Math.round(st.tx[Math.round(st.tf)])) emitFocus();
    return true;
  };
  const key: DomeBrowser['key'] = (k) => {
    if (open) return false;
    if (k === 'Escape') { if (edit) { setEdit(false); return true; } if (openB) { closeBundle(); return true; } return false; }
    if (k === 'ArrowLeft') stepItem(st, -1);
    else if (k === 'ArrowRight') stepItem(st, 1);
    else if (k === 'ArrowUp') stepFolder(st, -1);
    else if (k === 'ArrowDown') stepFolder(st, 1);
    else if (k === 'Enter' || k === ' ') {
      const f = focused(); if (!f.item) return true;
      if (f.item.kind === 'bundle') { const c = cellOfItem(f.fi, f.ii); if (c >= 0) emitBundle(f.fi, c); } else if (!edit) o.onEvent({ type: 'open', folder: f.folder, item: f.item });
      return true;
    } else return false;
    o.onEvent({ type: 'moved' }); emitFocus(); dirty = true;
    return true;
  };

  // ---- load / tick ----
  const load = async (renderer?: THREE.WebGLRenderer) => {
    layout();
    // the first screen's pictures (the focused row and its neighbours' fronts), with a timeout so a slow net never holds the sit
    const t0 = performance.now();
    while (fill(N_CELLS) && performance.now() - t0 < 2500) await new Promise((r) => setTimeout(r, 60));
    fill(N_CELLS);
    if (renderer) { renderer.initTexture(atlas); renderer.initTexture(labTex); }
    atlasDirty = labDirty = false;
  };
  group.visible = false;
  let prog = 0, lastT = 0, lastFocus = -1;
  const setProgress = (p: number) => {
    const np = Math.min(1, Math.max(0, p));
    if (prog <= 0.002 && np > 0.002) { entT = 0; entOn = true; dirty = true; } // the dome starts to rise: the rows' entrance begins
    else if (np < prog) entOn = false; // lowering: the rows follow the dome out (the soft reverse)
    prog = np;
    // the rows take over once the dome is well up and leave early as it lowers (no flattened sliver of thumbnails while the glass squashes)
    const t = Math.min(1, Math.max(0, (prog - 0.4) / 0.45)), e = t * t * (3 - 2 * t);
    picMat.opacity = e; labMat.opacity = e; shMat.opacity = e;
    group.visible = prog > 0.002;
  };
  setProgress(0);
  const tick = (t: number) => {
    const dt = Math.min(0.05, Math.max(0, t - lastT)); lastT = t; T = t;
    if (prog <= 0.002) return;
    curDt = dt;
    if (entOn) { entT += dt * 1000; dirty = true; if (entT >= entranceEndMs(view.length, o.reduced)) { entOn = false; } }
    const moving = tickState(st, dt, rate);
    if (freshId && performance.now() > freshUntil) { freshId = ''; cellS.fill(0); dirty = true; }
    if (moving || dirty || liftBusy || (edit && !o.reduced) || freshId) layout();
    if (moving || dirty || pending > 0 || usedN > 0) { const more = fill(3); void more; }
    const fz = focusFolder(st);
    if (fz !== lastFocus) { lastFocus = fz; emitUi(); }
    if (atlasDirty) { atlas.needsUpdate = true; atlasDirty = false; }
    if (labDirty) { labTex.needsUpdate = true; labDirty = false; }
  };
  const dispose = () => {
    window.clearTimeout(lpTimer); endGhost();
    [pics.g, labs.g, shd.g].forEach((g) => g.dispose());
    [picMat, labMat, shMat].forEach((m) => m.dispose());
    [atlas, labTex, shTex].forEach((t) => t.dispose());
    imgs.forEach((im) => { im.src = ''; }); imgs.clear();
  };
  layout();
  // the hand-lettered label face is a web font: paint the tags again once it is ready
  if (o.pl) loadDomeFonts(o.pl, () => { labSlotF.fill(-1); dirty = true; });
  else if (typeof document !== 'undefined' && document.fonts?.load) void document.fonts.load(`700 40px ${LETTER_FONT}`, 'つくったもの').then(() => { labSlotF.fill(-1); dirty = true; }).catch(() => undefined);
  return {
    group, load, setProgress, tick, dispose, setView, down, move, up, key, focused, setEdit,
    hitsItem: (x, y) => !!hitTest(x, y) || labelAt(x, y) >= 0,
    edges: () => { const f = Math.round(st.tf); return { atTop: f <= 0, atBottom: f >= st.n - 1, busy: open || edit || !!openB || !!colId }; },
    setOpen: (b) => { open = b; if (b) { drag = null; window.clearTimeout(lpTimer); } },
    setMode: (m) => { copyMode = m; emitUi(); },
    undo: () => { if (undo && canUndo(undo, performance.now())) { const before = lib; lib = undo.lib; undo = null; o.onLibrary?.(before, lib); rebuild(); } },
    setSource: (next) => { lib = next; undo = null; rebuild(); },
    addFolder: () => { const r = createFolder(lib, ''); freshFolder = r.id; if (commit(r, r.id)) { setEdit(true); } },
    setPlanet: (id) => { if (id === planetId) return; planetId = id; freshFolder = ''; openB = null; rebuild('made'); },
    deleteFocused: () => { const f = view[Math.round(st.tf)]; if (f) commit(deleteFolder(lib, f.id), view[Math.max(0, Math.round(st.tf) - 1)]?.id); },
    closeBundle,
    setColumn: (id) => { colId = id ?? ''; cellS.fill(0); dirty = true; fill(N_CELLS); },
    suppressNextTap: () => { skipTap = true; },
    takeOut: (folderId, bundleId, workId) => { commit(unbundle(lib, folderId, bundleId, workId), folderId); },
    rename: (i, title) => { const f = view[i]; if (f) commit(renameFolder(lib, f.id, title), f.id); },
    library: () => lib, ui,
    stats: { pictures: N_CELLS, tris: N_CELLS * 2 + 8, draws: 2 },
    debug: () => ({ f: st.f, tf: st.tf, x: [...st.x], tx: [...st.tx], used: usedN }),
  };
}
