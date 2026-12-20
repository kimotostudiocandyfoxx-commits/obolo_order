import * as THREE from 'three';
import { DOME, DEG, type V3 } from '@/lib/moon3d/params';
import {
  BROWSE, cellOf, focusFolder, focusIndex, itemPose, newState, pxPerFolder, pxPerItem, rowPose, rowStepFor, rowsOf, rubber, snapFolder, snapItem,
  stepFolder, stepItem, tapItem, tickState, viewScale, windowOf, type BrowseFolder, type BrowseItem, type CollectionSource, type Pose,
} from '@/lib/moon3d/domeBrowse';
import { rng } from './paint';

/**
 * The seated view's collection browser on the glass: FOLDER ROWS stacked vertically (the focused one large and centred, the neighbours above / below smaller
 * and faded), each row a line of ROUND thumbnails sliding sideways (lib/moon3d/domeBrowse.ts has the layout, snapping and focus rules; tested).
 * Drawing: ONE merged geometry of 28 quads (4 row buffers x 7 slots, all alive at most) with ONE shared atlas texture (the circle mask, the soft dark backing,
 * the dry-brush ring and the song badge are baked into each cell when it is filled, so nothing else is drawn per item), plus one tiny label mesh
 * (4 hand-painted tabs in a second small atlas). Two draws, ~64 triangles. The vertex arrays are preallocated and only rewritten while something moves.
 * Textures alive: 2 (the atlas and the label atlas); the pictures themselves are fetched lazily into a 16-entry LRU, drawn into their cell and never uploaded
 * one by one (the atlas is re-uploaded at most once per frame, only when a cell changed).
 */
export type BrowseEvent =
  | { type: 'open'; folder: BrowseFolder; item: BrowseItem }
  | { type: 'focus'; folder: number; index: number }
  | { type: 'moved' };
export type DomeBrowser = {
  group: THREE.Group;
  load: (renderer?: THREE.WebGLRenderer) => Promise<void>;
  setProgress: (p: number) => void;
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
  /** the opened item's neighbours for the large view (-1 / +1 within the folder), null at the ends */
  focused: () => { folder: BrowseFolder; item: BrowseItem; fi: number; ii: number };
  debug: () => { f: number; tf: number; x: number[]; tx: number[]; used: number };
};

const S = 192, COLS = 4, ROWS = 7, N_CELLS = COLS * ROWS; // atlas 768 x 1344
const LW = 512, LH = 128; // a label tab
const K_IN = 0.985; // the thumbnails hang a hair inside the glass
const FONTS = '"Hiragino Maru Gothic ProN","Zen Maru Gothic","Yu Gothic","Noto Sans JP",sans-serif';
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const pose: Pose = { x: 0, y: 0, size: 0, alpha: 0 };

export function createDomeBrowser(o: {
  decorate?: <M extends THREE.Material>(m: M) => M;
  source: CollectionSource;
  eye: V3;
  gaze: V3;
  /** the world's projection with the globe bend (client px) */
  project: (x: number, y: number, z: number) => { x: number; y: number; z: number };
  onEvent: (e: BrowseEvent) => void;
  light: boolean;
  reduced: boolean;
}): DomeBrowser {
  const D = <M extends THREE.Material>(m: M): M => (o.decorate ? o.decorate(m) : m);
  const folders = o.source.folders;
  const st = newState(folders.map((f) => f.items.length));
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
  atlasC.width = S * COLS; atlasC.height = S * ROWS;
  const A = atlasC.getContext('2d')!;
  const atlas = new THREE.CanvasTexture(atlasC);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.generateMipmaps = false; atlas.minFilter = THREE.LinearFilter; atlas.anisotropy = 1;
  const labC = document.createElement('canvas');
  labC.width = LW; labC.height = LH * 4;
  const L = labC.getContext('2d')!;
  const labTex = new THREE.CanvasTexture(labC);
  labTex.colorSpace = THREE.SRGBColorSpace; labTex.generateMipmaps = false; labTex.minFilter = THREE.LinearFilter; labTex.anisotropy = 1;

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
  const picMat = mkMat(atlas), labMat = mkMat(labTex);
  const picMesh = new THREE.Mesh(pics.g, picMat), labMesh = new THREE.Mesh(labs.g, labMat);
  picMesh.frustumCulled = labMesh.frustumCulled = false;
  picMesh.renderOrder = 8; labMesh.renderOrder = 9;
  group.add(picMesh, labMesh);

  // the centre / half-right of each live cell (screen hit tests on a tap)
  const ctr = new Float32Array(N_CELLS * 6);
  const cellF = new Int16Array(N_CELLS).fill(-1), cellI = new Int16Array(N_CELLS).fill(-1), cellS = new Uint8Array(N_CELLS); // state 0 none, 1 placeholder, 2 picture
  const used = new Uint8Array(N_CELLS);
  const cellA = new Float32Array(N_CELLS);
  let usedN = 0;

  /** the quad `q` of a geometry at (az, el) from the gaze azimuth, angular size w x h (deg), alpha a; writes ctr when c >= 0 */
  const quad = (g: { pos: Float32Array; col: Float32Array }, q: number, az: number, el: number, w: number, h: number, a: number, c: number, shade: number) => {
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
    const ux = ny * rz - nz * ry, uy = nz * rx - nx * rz, uz = nx * ry - ny * rx;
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
    if (c >= 0) { const j = c * 6; ctr[j] = px; ctr[j + 1] = py; ctr[j + 2] = pz; ctr[j + 3] = rx * hw; ctr[j + 4] = ry * hw; ctr[j + 5] = rz * hw; }
  };
  const hide = (g: { pos: Float32Array; col: Float32Array }, q: number) => { g.pos.fill(0, q * 12, q * 12 + 12); for (let k = 0; k < 4; k++) g.col[q * 16 + k * 4 + 3] = 0; };

  // ---- painting a cell ----
  const placeholderCols = ['#e8b9a7', '#b9d4e8', '#d6c7ec', '#c8e3c2', '#f3dfa6', '#e8c0d8'];
  function paintCell(c: number, item: BrowseItem, img: HTMLImageElement | null) {
    const x0 = (c % COLS) * S, y0 = Math.floor(c / COLS) * S, cx = x0 + S / 2, cy = y0 + S / 2;
    A.clearRect(x0, y0, S, S);
    // the soft dark backing (contrast against the glass and the sky)
    const g = A.createRadialGradient(cx, cy, S * 0.3, cx, cy, S * 0.5);
    g.addColorStop(0, 'rgba(14,16,50,0.66)'); g.addColorStop(0.72, 'rgba(14,16,50,0.5)'); g.addColorStop(1, 'rgba(14,16,50,0)');
    A.fillStyle = g; A.beginPath(); A.arc(cx, cy, S * 0.5, 0, 6.2832); A.fill();
    // the picture, centre-cropped to the circle
    const r = S * 0.375;
    A.save(); A.beginPath(); A.arc(cx, cy, r, 0, 6.2832); A.clip();
    if (img && img.naturalWidth) {
      const m = Math.min(img.naturalWidth, img.naturalHeight), sx = (img.naturalWidth - m) / 2, sy = (img.naturalHeight - m) / 2;
      A.drawImage(img, sx, sy, m, m, cx - r, cy - r, r * 2, r * 2);
    } else {
      const h = hash(item.id);
      A.fillStyle = placeholderCols[h % placeholderCols.length]; A.fillRect(cx - r, cy - r, r * 2, r * 2);
      const rr = rng(h);
      for (let i = 0; i < 7; i++) { A.fillStyle = `rgba(255,255,255,${0.18 + rr() * 0.2})`; A.beginPath(); A.ellipse(cx + (rr() - 0.5) * r * 1.4, cy + (rr() - 0.5) * r * 1.4, 8 + rr() * 22, 4 + rr() * 9, rr() * 3, 0, 6.2832); A.fill(); }
    }
    A.restore();
    // the dry-brush ring: two cream passes with small gaps and a wobbling radius, a thin silver pass inside (no glow)
    const rr = rng(hash(item.id) ^ 0x9e3779b9);
    A.lineCap = 'round';
    for (let pass = 0; pass < 3; pass++) {
      A.strokeStyle = pass === 2 ? 'rgba(205,214,240,0.8)' : pass === 1 ? 'rgba(246,236,210,0.62)' : 'rgba(250,243,224,0.95)';
      A.lineWidth = pass === 2 ? 2 : pass === 1 ? 3 : 6.5;
      const rad = r + (pass === 2 ? -5 : pass === 1 ? 4 : 1.5);
      let a = rr() * 6.28;
      const end = a + 6.2832;
      while (a < end - 0.05) {
        const len = 0.5 + rr() * 0.9;
        const gap = pass === 0 ? 0 : 0.03 + rr() * 0.1;
        A.beginPath(); A.arc(cx, cy, rad + (rr() - 0.5) * 1.6, a, Math.min(end, a + len)); A.stroke();
        a += len + gap;
      }
    }
    if (item.kind === 'song') {
      // a tiny brushed music note on the ring (lower right)
      const bx = cx + Math.cos(0.8) * (r + 2), by = cy + Math.sin(0.8) * (r + 2), br = S * 0.085;
      A.fillStyle = '#f6ecd2'; A.beginPath(); A.arc(bx, by, br, 0, 6.2832); A.fill();
      A.strokeStyle = 'rgba(120,98,70,0.7)'; A.lineWidth = 1.6; A.stroke();
      A.fillStyle = '#5a4a7a'; A.strokeStyle = '#5a4a7a'; A.lineWidth = 2.6; A.lineCap = 'round';
      A.beginPath(); A.ellipse(bx - 3.5, by + 5, 4.6, 3.4, -0.4, 0, 6.2832); A.fill();
      A.beginPath(); A.moveTo(bx + 0.6, by + 4); A.lineTo(bx + 0.6, by - 8); A.quadraticCurveTo(bx + 6, by - 7, bx + 7, by - 1); A.stroke();
    }
    atlasDirty = true;
  }
  let atlasDirty = false;

  // ---- label tabs ----
  function planetIcon(g: CanvasRenderingContext2D, planet: string, x: number, y: number, r: number) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.clip();
    const base: Record<string, string> = { jupiter: '#e9bd8a', mercury: '#b6c0d8', mars: '#dd7a5c', venus: '#f0d58c', saturn: '#e6cf9a', own: '#f6e6a0' };
    g.fillStyle = base[planet] ?? '#cfc8e6'; g.fillRect(x - r, y - r, r * 2, r * 2);
    if (planet === 'jupiter' || planet === 'saturn') { g.fillStyle = 'rgba(176,112,72,0.55)'; for (const k of [-0.45, -0.05, 0.38]) g.fillRect(x - r, y + k * r - 3, r * 2, 6 + (k > 0 ? 2 : 0)); }
    else if (planet === 'mercury') { g.fillStyle = 'rgba(110,122,160,0.55)'; for (const [dx, dy, rr] of [[-0.35, -0.2, 0.2], [0.3, 0.2, 0.26], [-0.1, 0.5, 0.14]]) { g.beginPath(); g.arc(x + dx * r, y + dy * r, rr * r, 0, 6.2832); g.fill(); } }
    else if (planet === 'mars') { g.fillStyle = 'rgba(150,64,44,0.5)'; g.beginPath(); g.ellipse(x - r * 0.2, y + r * 0.1, r * 0.5, r * 0.22, 0.3, 0, 6.2832); g.fill(); }
    g.restore();
    g.strokeStyle = '#7a5e44'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.stroke();
    if (planet === 'own') { g.fillStyle = '#c9892f'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -1.5708 + i * 0.6283, rr = i % 2 ? r * 0.28 : r * 0.62; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
  }
  function paintLabel(slot: number, f: BrowseFolder) {
    const y0 = slot * LH;
    L.clearRect(0, y0, LW, LH);
    const rr = rng(hash(f.id));
    L.fillStyle = 'rgba(248,239,216,0.96)';
    L.beginPath(); L.roundRect(6, y0 + 14, LW - 12, LH - 28, 30); L.fill();
    L.strokeStyle = 'rgba(122,94,68,0.55)'; L.lineWidth = 3; L.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const a = rr() * 0.8; L.beginPath(); L.moveTo(24 + rr() * 60 + i * 70, y0 + 15 + a); L.lineTo(24 + rr() * 60 + i * 70 + 50 + rr() * 40, y0 + 15 + a); L.stroke(); }
    planetIcon(L, f.planet, 62, y0 + LH / 2, 30);
    L.fillStyle = '#5b4630'; L.font = `700 46px ${FONTS}`; L.textBaseline = 'middle'; L.textAlign = 'left';
    L.fillText(f.title, 112, y0 + LH / 2 + 2, LW - 150);
    labDirty = true;
  }
  let labDirty = false;
  const labSlotF = new Int16Array(4).fill(-1);

  // ---- images (lazy, LRU of 16) ----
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
      im.onload = () => { pending--; imgs.set(url, im); asked.delete(url); if (imgs.size > 16) { const k = imgs.keys().next().value as string; const old = imgs.get(k); if (old) old.src = ''; imgs.delete(k); } };
      im.onerror = () => { pending--; asked.delete(url); };
      im.src = url;
    }
    return null;
  };

  // ---- view / scale ----
  let VW = 1180, VH = 820;
  const FOV_V = 56;
  let vs = 1;
  const setView = (w: number, h: number) => {
    VW = w; VH = h;
    const hf = (2 * Math.atan(Math.tan((FOV_V * DEG) / 2) * (w / Math.max(1, h)))) / DEG;
    vs = viewScale(hf);
    dirty = true;
  };
  let dirty = true;

  // ---- the layout: write every live quad (only while something moves) ----
  const layout = () => {
    used.fill(0); usedN = 0;
    const rs = rowsOf(st.f, st.n);
    const step = rowStepFor(vs);
    const labUsed = [false, false, false, false];
    for (let r = rs.from; r <= rs.to; r++) {
      const rp = rowPose(r - st.f, BROWSE.rowEl, step);
      if (rp.alpha < 0.01) continue;
      const w = windowOf(st.x[r], st.counts[r]);
      for (let i = w.from; i <= w.to; i++) {
        itemPose(i - st.x[r], rp.el, rp.s * vs, pose);
        const a = pose.alpha * rp.alpha;
        const c = cellOf(r, i);
        if (a < 0.01) continue;
        used[c] = 1; usedN++; cellA[c] = a;
        if (cellF[c] !== r || cellI[c] !== i) { cellF[c] = r; cellI[c] = i; cellS[c] = 0; }
        quad(pics, c, pose.x, pose.y, pose.size, pose.size, a, c, 0.62 + 0.38 * a);
      }
      const ls = r % 4, B = BROWSE.size * rp.s * vs;
      labUsed[ls] = true;
      if (labSlotF[ls] !== r) { labSlotF[ls] = r; paintLabel(ls, folders[r]); }
      quad(labs, ls, 0, rp.el + B * 0.5 + 3.4 * rp.s * vs + 1.2, 15 * rp.s * vs, 3.75 * rp.s * vs, rp.alpha, -1, 1);
    }
    for (let c = 0; c < N_CELLS; c++) if (!used[c]) hide(pics, c);
    for (let q = 0; q < 4; q++) if (!labUsed[q]) hide(labs, q);
    (pics.g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (pics.g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    (labs.g.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (labs.g.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    dirty = false;
  };
  /** fill the cells whose item changed (or whose picture just arrived): at most `budget` per call */
  const fill = (budget: number): boolean => {
    let more = false;
    for (let c = 0; c < N_CELLS; c++) {
      if (!used[c]) continue;
      if (cellS[c] === 2) continue;
      const it = folders[cellF[c]]?.items[cellI[c]];
      if (!it) continue;
      const img = getImg(it.imageUrl);
      if (cellS[c] === 0 || img) {
        if (budget <= 0) { more = true; continue; }
        paintCell(c, it, img); budget--;
        cellS[c] = img ? 2 : 1;
      }
      if (cellS[c] === 1) more = true;
    }
    return more || pending > 0;
  };

  // ---- the focus / input ----
  let open = false;
  const rate = o.reduced ? 0 : o.light ? 16 : 11;
  type Drag = { x0: number; y0: number; t0: number; mode: '' | 'h' | 'v'; xs: number; fs: number; row: number; lx: number; ly: number; lt: number; vx: number; vy: number };
  let drag: Drag | null = null;
  const focused = () => { const fi = focusFolder(st), ii = focusIndex(st); return { folder: folders[fi], item: folders[fi].items[ii], fi, ii }; };
  const emitFocus = () => o.onEvent({ type: 'focus', folder: focusFolder(st), index: focusIndex(st) });
  const hitTest = (x: number, y: number): { row: number; idx: number } | null => {
    let best = -1, bd = 1e9;
    for (let c = 0; c < N_CELLS; c++) {
      if (!used[c] || cellA[c] < 0.25) continue;
      const j = c * 6;
      const p = o.project(ctr[j], ctr[j + 1], ctr[j + 2]);
      if (p.z > 1) continue;
      const q = o.project(ctr[j] + ctr[j + 3], ctr[j + 1] + ctr[j + 4], ctr[j + 2] + ctr[j + 5]);
      const rad = Math.hypot(q.x - p.x, q.y - p.y) * 0.95;
      const d = Math.hypot(x - p.x, y - p.y) / Math.max(1, rad);
      if (d < 1 && d < bd) { bd = d; best = c; }
    }
    return best < 0 ? null : { row: cellF[best], idx: cellI[best] };
  };
  const tapAt = (x: number, y: number) => {
    const h = hitTest(x, y);
    if (!h) return;
    const r = tapItem(st, h.row, h.idx);
    if (r === 'open') { const f = focused(); o.onEvent({ type: 'open', folder: f.folder, item: f.item }); }
    else if (r === 'moved') { o.onEvent({ type: 'moved' }); }
    dirty = true;
  };
  const down: DomeBrowser['down'] = (x, y, ts) => {
    if (open) return false;
    const f = focusFolder(st);
    drag = { x0: x, y0: y, t0: ts, mode: '', xs: st.x[f], fs: st.f, row: f, lx: x, ly: y, lt: ts, vx: 0, vy: 0 };
    st.tf = Math.round(st.f); // a finger down stops a slide in progress
    return true;
  };
  const move: DomeBrowser['move'] = (x, y, ts) => {
    const d = drag;
    if (!d) return false;
    const dx = x - d.x0, dy = y - d.y0;
    if (!d.mode && Math.hypot(dx, dy) > 10) { d.mode = Math.abs(dx) > Math.abs(dy) * 1.1 ? 'h' : 'v'; o.onEvent({ type: 'moved' }); }
    const dt = Math.max(1, ts - d.lt);
    if (d.mode === 'h') {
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
    if (!d) return false;
    const before = [focusFolder(st), focusIndex(st)];
    if (cancelled) { st.tf = Math.round(st.f); st.tx[d.row] = Math.round(st.x[d.row]); }
    else if (!d.mode) { if (ts - d.t0 < 450) tapAt(x, y); }
    else if (d.mode === 'h') st.tx[d.row] = snapItem(st.x[d.row], d.vx, st.counts[d.row]);
    else st.tf = snapFolder(Math.round(d.fs), y - d.y0, d.vy, st.n);
    dirty = true;
    if (before[0] !== Math.round(st.tf) || before[1] !== Math.round(st.tx[Math.round(st.tf)])) emitFocus();
    return true;
  };
  const key: DomeBrowser['key'] = (k) => {
    if (open) return false;
    if (k === 'ArrowLeft') stepItem(st, -1);
    else if (k === 'ArrowRight') stepItem(st, 1);
    else if (k === 'ArrowUp') stepFolder(st, -1);
    else if (k === 'ArrowDown') stepFolder(st, 1);
    else if (k === 'Enter' || k === ' ') { const f = focused(); if (f.item) o.onEvent({ type: 'open', folder: f.folder, item: f.item }); return true; }
    else return false;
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
  let prog = 0, lastT = 0;
  const setProgress = (p: number) => {
    prog = Math.min(1, Math.max(0, p));
    const e = prog * prog;
    picMat.opacity = e; labMat.opacity = e;
    group.visible = prog > 0.002;
  };
  setProgress(0);
  const tick = (t: number) => {
    const dt = Math.min(0.05, Math.max(0, t - lastT)); lastT = t;
    if (prog <= 0.002) return;
    const moving = tickState(st, dt, rate);
    if (moving || dirty) layout();
    if (moving || dirty || pending > 0 || usedN > 0) { const more = fill(3); void more; }
    if (atlasDirty) { atlas.needsUpdate = true; atlasDirty = false; }
    if (labDirty) { labTex.needsUpdate = true; labDirty = false; }
  };
  const dispose = () => {
    [pics.g, labs.g].forEach((g) => g.dispose());
    [picMat, labMat].forEach((m) => m.dispose());
    [atlas, labTex].forEach((t) => t.dispose());
    imgs.forEach((im) => { im.src = ''; }); imgs.clear();
  };
  layout();
  return {
    group, load, setProgress, tick, dispose, setView, down, move, up, key, focused,
    setOpen: (b) => { open = b; if (b) drag = null; },
    stats: { pictures: N_CELLS, tris: N_CELLS * 2 + 8, draws: 2 },
    debug: () => ({ f: st.f, tf: st.tf, x: [...st.x], tx: [...st.tx], used: usedN }),
  };
}
