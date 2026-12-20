import { fillInkCentred } from '@/lib/frame/eightMark';
import * as THREE from 'three';
import { bend } from './look';
import { frameOffOf } from './cutin/MeadowFrames';
import { THEMES, themeOf } from '@/components/frame/themes';
import { getFrameShape } from '@/lib/frame/shape';
import { loadTitleFont, titleFamily } from '@/components/frame/fonts';
import { salePeek, saleSeed } from '@/components/frame/SaleLayer';
import { saleVariantOf, type SaleVariant } from '@/lib/work/sale';
import { idleCellOf, workSrcOf } from '@/lib/meadow/cutinWork';
import { setHandle } from '@/lib/debugHandle';
import type { MeadowState } from '@/lib/meadow/world';
import { planetTheme } from '@/lib/planet/current';
import type { IdleWorks } from '@/lib/sky/islandWorks';

/**
 * The idle winged frames INSIDE the WebGL scene (client 2026-12-18: far frames were drawn in front of nearer trees because they were a DOM overlay). Every
 * free friend near the camera has a small winged round frame: two instanced draws (one camera-facing quad per frame, one quad per wing), both depth-tested
 * with the rest of the meadow, so trees, bushes, friends and the hero hide whatever is behind them. The frame bodies come from one canvas atlas (12 works,
 * ring art + picture, drawn once; redrawn if the round / square setting changes); the wings are one texture and flap by their instance matrix (CPU, 24 x 2 small
 * matrices). `?frameoff=mid | ground | gap | trail | high` picks where each floats (default mid); trail follows its friend on a soft spring.
 * Positions are in meadow world units (the shared bend is applied by the material, like every other part). LOD: at most 24 nearest, hidden under 16 px.
 */
const CELL = 256;
const COLS = 4;
/** the atlas row of a cell, counted from the TOP of the canvas (where drawAtlas draws it) and from the BOTTOM (what the shader's v needs: the CanvasTexture is flipY). R132 bug: the shader used the top count, so a friend showed another cell's picture (and normal friends showed the for-sale teaser rows) */
export const atlasRowTop = (cell: number, cols = 4) => Math.floor(cell / cols);
export const atlasRowGL = (cell: number, rows = 6, cols = 4) => rows - 1 - atlasRowTop(cell, cols);
const ROWS = 6; // rows 0-2: the 12 normal works, rows 3-5: the same 12 as FOR-SALE wrapped teasers (lib/work/sale.ts)
const NW = 12;
const MAX = 24;
/** the frame's diameter in world units (a friend is FIG = 2.5 tall) and the head's place relative to the friend's hover y */
const DW = 1.05;
const HEAD_TOP = 0.45;

export type IdleFrame = { id: number; who: number; x: number; y: number; d: number; hx: number; hy: number; hr: number; cy: number; h: number; gy: number };

/** `works` (sky islands, lib/sky/islandWorks.ts): the atlas pictures and each friend's cell from the island's own posts; without it the plaza's works */

export function createIdleFrames(deps: { keep: <T extends { dispose(): void }>(x: T) => T; add: (name: string, o: THREE.Object3D) => void; fig: number; bendY: (x: number, z: number) => number; works?: IdleWorks }) {
  const { keep, add, bendY, works } = deps;
  const srcOf = (i: number): string | null => (works ? works.srcs[i] ?? null : workSrcOf(i));
  const mode = frameOffOf(typeof window === 'undefined' ? '' : window.location.search);
  const reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const theme = themeOf(planetTheme());

  // ---- the atlas: 12 cells, ring art + picture; redrawn when the pictures / art arrive and when the shape setting changes
  const canvas = document.createElement('canvas');
  canvas.width = CELL * COLS;
  canvas.height = CELL * ROWS;
  const g = canvas.getContext('2d')!;
  const atlasTex = keep(new THREE.CanvasTexture(canvas));
  atlasTex.colorSpace = THREE.SRGBColorSpace;
  atlasTex.anisotropy = 4;
  const imgs: (HTMLImageElement | null)[] = Array(NW).fill(null);
  let ringImg: HTMLImageElement | null = null;
  let shape = getFrameShape();
  let dirty = true;
  const load = (src: string, cb: (im: HTMLImageElement) => void) => {
    const im = new Image();
    im.onload = () => cb(im);
    im.src = src;
  };
  for (let i = 0; i < NW; i++) {
    const src = srcOf(i);
    if (src) load(src, (im) => ((imgs[i] = im), (dirty = true)));
  }
  if (theme.art.frame) load(theme.art.frame, (im) => ((ringImg = im), (dirty = true)));
  void loadTitleFont(planetTheme()).then(() => (dirty = true));
  const onShape = () => ((shape = getFrameShape()), (dirty = true));
  window.addEventListener('obolo:frame-shape', onShape);


  // the FOR-SALE cells (same looks as components/frame/SaleLayer, painted once into the atlas: no extra draw call)
  const saleV: SaleVariant = saleVariantOf(typeof window === 'undefined' ? '' : window.location.search);
  const PAPER = ['#fffaf0', '#f7ecd2', '#ecdcb8'];
  const drawSale = (i: number) => {
    const k = NW + i;
    const x0 = (k % COLS) * CELL, y0 = Math.floor(k / COLS) * CELL;
    const im = imgs[i];
    const seed = saleSeed(srcOf(i) ?? workSrcOf(i));
    // the peek stays in the picture's middle (never past its edge: the fill showed as a dark band at the top, owner 12/19)
    const { ox, oy } = salePeek(seed);
    g.save();
    g.translate(x0, y0);
    const ring = (cx: number, cy: number, dd: number) => {
      if (ringImg) g.drawImage(ringImg, cx - dd / 2, cy - dd / 2, dd, dd);
      else {
        g.strokeStyle = '#d49a4a';
        g.lineWidth = dd * 0.11;
        g.beginPath();
        g.arc(cx, cy, dd * 0.45, 0, Math.PI * 2);
        g.stroke();
      }
    };
    const teaser = (cx: number, cy: number, r: number) => {
      g.save();
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = '#f3e6cf';
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
      if (im) {
        const sc = Math.max((r * 2) / im.naturalWidth, (r * 2) / im.naturalHeight) * 2.1;
        const w = im.naturalWidth * sc, h = im.naturalHeight * sc;
        g.drawImage(im, cx - w * ox, cy - h * oy, w, h);
      }
      g.restore();
    };
    const coin = (cx: number, cy: number, r: number, wax: boolean) => {
      const gr = g.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
      if (wax) (gr.addColorStop(0, '#d8715a'), gr.addColorStop(0.6, '#b5523a'), gr.addColorStop(1, '#8f3a28'));
      else (gr.addColorStop(0, PAPER[0]), gr.addColorStop(0.62, PAPER[1]), gr.addColorStop(1, PAPER[2]));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = wax ? '#7a2e20' : '#c8a06a';
      g.lineWidth = Math.max(2, r * 0.09);
      g.stroke();
      g.fillStyle = wax ? '#ffe9d6' : '#4a3220';
      g.font = `900 ${r * 1.3}px ${titleFamily(planetTheme())}`;
      fillInkCentred(g, '8', cx, cy);
    };
    const c = CELL / 2, hole = CELL * theme.hole;
    if (saleV === 'b') {
      // the figure 8: two stacked rings
      // both rings must lie INSIDE the cell (owner 12/19: the lower ring was cut off at the bottom): upper bottom .64, lower bottom .98 of the cell height
      const du = CELL * 0.62, dl = CELL * 0.42, uy = CELL * 0.33, ly = CELL * 0.77;
      teaser(c, uy, du * theme.hole);
      ring(c, uy, du);
      coin(c, ly, dl * theme.hole, false);
      ring(c, ly, dl);
    } else {
      // a / c: the round frame, the picture wrapped
      g.save();
      g.beginPath();
      g.arc(c, c, hole, 0, Math.PI * 2);
      g.clip();
      const pg = g.createRadialGradient(c * 0.7, c * 0.6, 10, c, c, hole);
      pg.addColorStop(0, PAPER[0]); pg.addColorStop(0.62, PAPER[1]); pg.addColorStop(1, PAPER[2]);
      g.fillStyle = pg;
      g.fillRect(0, 0, CELL, CELL);
      if (saleV === 'c') {
        g.fillStyle = '#e1c797';
        g.fillRect(0, c + CELL * 0.01, CELL, CELL * 0.17);
      }
      g.restore();
      if (saleV === 'a') {
        teaser(c, c - CELL * 0.16, CELL * 0.155);
        coin(c, c + CELL * 0.2, CELL * 0.135, false);
      } else {
        teaser(c, c - CELL * 0.2, CELL * 0.14);
        coin(c, c + CELL * 0.095, CELL * 0.13, true);
      }
      ring(c, c, CELL);
    }
    g.restore();
  };

  const drawAtlas = () => {
    dirty = false;
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < NW; i++) {
      const x0 = (i % COLS) * CELL, y0 = Math.floor(i / COLS) * CELL;
      const c = CELL / 2;
      const hole = CELL * theme.hole;
      g.save();
      g.translate(x0, y0);
      g.beginPath();
      if (shape === 'square') g.roundRect(c - hole * 0.86, c - hole * 0.86, hole * 1.72, hole * 1.72, hole * 0.34);
      else g.arc(c, c, hole, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = '#3a2a1a';
      g.fillRect(0, 0, CELL, CELL);
      const im = imgs[i];
      if (im) {
        // 'contain' (Mercury's jackets): the whole picture inside the circle (its diagonal = the hole's diameter), on the label colour
        const contain = theme.fit === 'contain' && shape !== 'square';
        if (contain) (g.fillStyle = theme.holeBg ?? '#fff0e6'), g.fillRect(0, 0, CELL, CELL);
        const s = contain ? (hole * 2) / Math.hypot(im.naturalWidth, im.naturalHeight) : Math.max((hole * 2) / im.naturalWidth, (hole * 2) / im.naturalHeight);
        g.drawImage(im, c - (im.naturalWidth * s) / 2, c - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
      }
      g.restore();
      g.save();
      g.translate(x0, y0);
      if (ringImg && shape !== 'square') g.drawImage(ringImg, 0, 0, CELL, CELL);
      else {
        // a plain wooden ring (square view, or the art not loaded yet)
        const grad = g.createLinearGradient(0, 0, CELL, CELL);
        grad.addColorStop(0, '#f3c983');
        grad.addColorStop(0.5, '#d49a4a');
        grad.addColorStop(1, '#9a5f2a');
        g.strokeStyle = grad;
        g.lineWidth = CELL * 0.075;
        g.beginPath();
        if (shape === 'square') g.roundRect(c - hole * 0.86 - 8, c - hole * 0.86 - 8, hole * 1.72 + 16, hole * 1.72 + 16, hole * 0.4);
        else g.arc(c, c, CELL * 0.465, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    }
    for (let i = 0; i < NW; i++) drawSale(i);
    atlasTex.needsUpdate = true;
  };

  // ---- the wing texture (one picture; the right wing is its mirror)
  const wingCanvas = document.createElement('canvas');
  wingCanvas.width = 256;
  wingCanvas.height = 256;
  const wingTex = keep(new THREE.CanvasTexture(wingCanvas));
  wingTex.colorSpace = THREE.SRGBColorSpace;
  const wg = wingCanvas.getContext('2d')!;
  const drawWingFallback = () => {
    wg.clearRect(0, 0, 256, 256);
    wg.fillStyle = '#f8f5fc';
    wg.strokeStyle = '#d6cae5';
    wg.lineWidth = 3;
    for (const [rot, len] of [[-84, 150], [-60, 190], [-34, 205], [-10, 160]]) {
      wg.save();
      wg.translate(230, 170);
      wg.rotate((rot * Math.PI) / 180);
      wg.beginPath();
      wg.moveTo(0, 0);
      wg.bezierCurveTo(-40, -len * 0.2, -45, -len * 0.8, -6, -len);
      wg.bezierCurveTo(30, -len * 0.95, 30, -len * 0.3, 0, 0);
      wg.fill();
      wg.stroke();
      wg.restore();
    }
    wingTex.needsUpdate = true;
  };
  const wingAspect = theme.art.wingAspect ?? 0.8;
  const wingRoot = theme.art.wingRoot ?? [0.9, 0.8];
  if (theme.art.wing) {
    drawWingFallback();
    load(theme.art.wing, (im) => {
      wg.clearRect(0, 0, 256, 256);
      wg.drawImage(im, 0, 0, 256, 256); // stretched to the square: the quad is wingAspect wide, so it un-stretches
      wingTex.needsUpdate = true;
    });
  } else drawWingFallback();
  // the art's picture content occupies (w, h) of the 256 canvas: aspect gives the UV window
  const wUv = theme.art.wing ? Math.min(1, (256 * 1) / 256) : 1;
  void wUv;

  // ---- geometry + materials + instanced meshes
  const bodyGeo = keep(new THREE.PlaneGeometry(1, 1));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  bodyGeo.setAttribute('aCell', aCell);
  const bodyMat = keep(bend(new THREE.MeshBasicMaterial({ map: atlasTex, alphaTest: 0.35, side: THREE.DoubleSide, toneMapped: false }), 'ifb'));
  {
    const prev = bodyMat.onBeforeCompile;
    bodyMat.onBeforeCompile = (sh, r) => {
      prev?.call(bodyMat, sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, ' + COLS + '.0), ' + (ROWS - 1).toFixed(1) + ' - floor(aCell / ' + COLS + '.0))) * vec2(' + (1 / COLS).toFixed(4) + ', ' + (1 / ROWS).toFixed(4) + ');\n#endif');
    };
    const k0 = bodyMat.customProgramCacheKey.bind(bodyMat);
    bodyMat.customProgramCacheKey = () => k0() + 'atlas2';
  }
  const bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX);
  bodyMesh.count = 0;
  bodyMesh.frustumCulled = false;
  add('idleframes', bodyMesh);

  // the wing quad has its root at the origin (the art's root point), so the matrix can swing it
  const wingGeo = keep(new THREE.PlaneGeometry(1, 1));
  wingGeo.translate(-(wingRoot[0] - 0.5), wingRoot[1] - 0.5, 0);
  const wingMat = keep(bend(new THREE.MeshBasicMaterial({ map: wingTex, alphaTest: 0.3, side: THREE.DoubleSide, toneMapped: false }), 'ifw'));
  const wingMesh = new THREE.InstancedMesh(wingGeo, wingMat, MAX * 2);
  wingMesh.count = 0;
  wingMesh.frustumCulled = false;
  add('idleframes', wingMesh);

  // ---- per-frame state
  const away = new Set<number>();
  const seen = new Map<number, { x: number; y: number; z: number; vx: number; vy: number; vz: number; pop: number; rate: number }>();
  const onOpen = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) away.add(id); };
  const onClose = (e: Event) => { const id = (e as CustomEvent<{ id: number }>).detail?.id; if (id != null) away.delete(id); };
  window.addEventListener('meadow:cardopen', onOpen);
  window.addEventListener('meadow:cardclose', onClose);

  const v = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const m = new THREE.Matrix4(), qz = new THREE.Quaternion(), qq = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
  const cellOf = (id: number, who: number): number | null => (works ? works.cellOf(id) : idleCellOf(id, who, NW));
  let list: IdleFrame[] = [];

  const targetOf = (f: MeadowState['friends'][number], yb: number, cam: THREE.Camera, out: THREE.Vector3) => {
    cam.getWorldDirection(fwd);
    let cy: number;
    let back = 0.12;
    if (mode === 'high') cy = yb + 2.6;
    else if (mode === 'ground') (cy = Math.max(0.55 * DW, yb - 1.02 - 0.7 * DW)), (back = 0.5);
    else if (mode === 'mid') cy = yb + 0.12 + HEAD_TOP - 0.12 + 0.35 * DW + 0.5 * DW;
    else (cy = yb + HEAD_TOP + 0.5 * DW - 0.04), (back = 0.45);
    out.set(f.x, cy, f.z).addScaledVector(fwd, back);
    return out;
  };

  /** `shown` (optional): only these friends carry a frame (the plaza's draw radius: a friend not drawn has no frame either) */
  function update(dt: number, t: number, cam: THREE.PerspectiveCamera, st: MeadowState, W: number, H: number, shown?: (id: number) => boolean) {
    if (dirty) drawAtlas();
    cam.updateMatrixWorld();
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    up.setFromMatrixColumn(cam.matrixWorld, 1);
    const q = cam.quaternion;
    const near: { f: MeadowState['friends'][number]; dist: number }[] = [];
    for (const f of st.friends) {
      if (f.taken || (shown && !shown(f.id)) || (works && works.cellOf(f.id) == null)) continue;
      near.push({ f, dist: Math.hypot(f.x - cam.position.x, f.z - cam.position.z) });
    }
    near.sort((a, b) => a.dist - b.dist);
    const out: IdleFrame[] = [];
    let n = 0, w = 0;
    const alive = new Set<number>();
    const focal = (H / 2) / Math.tan((cam.fov * Math.PI) / 360);
    for (const { f } of near) {
      if (n >= MAX) break;
      const yb = f.y + Math.sin(t * 2 + f.ph) * 0.15;
      targetOf(f, yb, cam, v);
      // screen size: LOD (hidden under 16 px; the frame is drawn at its world size, perspective does the rest)
      p.copy(v).sub(cam.position);
      const depth = p.dot(fwd.setFromMatrixColumn(cam.matrixWorld, 2).negate());
      if (depth < 0.5) continue;
      const px = (DW * focal) / depth;
      if (px < 16) continue;
      let st0 = seen.get(f.id);
      if (!st0) seen.set(f.id, (st0 = { x: v.x, y: v.y, z: v.z, vx: 0, vy: 0, vz: 0, pop: 0, rate: 1 }));
      alive.add(f.id);
      let fv = 0;
      if (mode === 'trail' && !reduced) {
        // a soft spring: the frame lags behind its friend a little; the wings beat faster while the friend moves
        const ax = (v.x - st0.x) * 70 - st0.vx * 11, ay = (v.y - st0.y) * 70 - st0.vy * 11, az = (v.z - st0.z) * 70 - st0.vz * 11;
        st0.vx += ax * dt; st0.vy += ay * dt; st0.vz += az * dt;
        st0.x += st0.vx * dt; st0.y += st0.vy * dt; st0.z += st0.vz * dt;
        fv = Math.hypot(st0.vx, st0.vz);
      } else {
        st0.x = v.x; st0.y = v.y; st0.z = v.z;
      }
      st0.rate += ((1 + Math.min(1.6, fv / 4)) - st0.rate) * Math.min(1, dt * 6);
      const gone = away.has(f.id);
      st0.pop += ((gone ? 0 : 1) - st0.pop) * Math.min(1, dt * (gone ? 14 : 7));
      const sc = DW * (st0.pop < 0.02 ? 0.0001 : st0.pop * (1 + (st0.pop < 0.9 && !gone ? 0.12 : 0)));
      // the bob (a little vertical sway on top of the friend's own)
      const bob = reduced ? 0 : Math.sin(t * 1.7 + f.ph * 2) * 0.05;
      p.set(st0.x, st0.y + bob, st0.z);
      // body
      s.set(sc, sc, 1);
      m.compose(p, q, s);
      bodyMesh.setMatrixAt(n, m);
      const cellIdx = cellOf(f.id, f.who) ?? 0;
      aCell.setX(n, cellIdx);
      const isSale = cellIdx >= NW;
      // wings: root on the ring's side, swung by the flap
      const hh = sc * (isSale ? 0.7 : 0.62), ww = hh * wingAspect;
      const speed = 0.62 + 0.9 * (1 - Math.min(1, px / 44)) + (n % 5) * 0.04;
      const swing = reduced ? 0 : Math.sin(((t * st0.rate) / speed) * Math.PI * 2 * 0.6 + f.ph) * 0.28;
      for (const side of [-1, 1]) {
        v.copy(p).addScaledVector(right, side * sc * (isSale ? 0.26 : 0.38)).addScaledVector(up, sc * (isSale ? 0.23 : 0.1)).addScaledVector(fwd, 0.03);
        qz.setFromAxisAngle(zAxis, side * (0.1 + swing + 0.16));
        qq.copy(q).multiply(qz);
        s.set(side < 0 ? ww : -ww, hh, 1);
        m.compose(v, qq, s);
        wingMesh.setMatrixAt(w++, m);
      }
      // the screen place (for the tap card's zoom and for picking): the ring centre, its size in px, and the friend's head / body
      p.y += bendY(p.x, p.z);
      p.project(cam);
      const sx = ((p.x + 1) / 2) * W, sy = ((1 - p.y) / 2) * H;
      v.set(f.x, yb + 0.12 + bendY(f.x, f.z), f.z).project(cam);
      const hx = ((v.x + 1) / 2) * W, hy = ((1 - v.y) / 2) * H;
      out.push({ id: f.id, who: f.who, x: sx, y: sy, d: px * sc / DW, hx, hy, hr: (0.33 * focal) / depth, cy: hy, h: (3 * focal) / depth * 0.5 * 2, gy: sy });
      n++;
    }
    for (const id of [...seen.keys()]) if (!alive.has(id)) seen.delete(id);
    bodyMesh.count = n;
    wingMesh.count = w;
    bodyMesh.instanceMatrix.needsUpdate = true;
    wingMesh.instanceMatrix.needsUpdate = true;
    aCell.needsUpdate = true;
    list = out;
  }

  // debug handle (dev / ?debug=1 only): the automated idle-art === card-art check (scripts/screens/art.mjs) reads the atlas through it
  const dropHandle = setHandle('__idleArt', {
    cellOf: (id: number, who: number) => cellOf(id, who),
    /** the frames as drawn this frame (screen px): the check crops the REAL render here and compares it with the card */
    frames: () => list,
    flipY: () => atlasTex.flipY,
    srcOfCell: (cell: number) => imgs[cell % NW]?.src ?? null,
    /** the picture area of a cell (the central 56 % of the picture hole's diameter) as a data URL: what the idle frame shows of the work */
    crop: (cell: number) => {
      const k = cell, x0 = (k % COLS) * CELL, y0 = Math.floor(k / COLS) * CELL, r = CELL * theme.hole * 0.56, c = document.createElement('canvas');
      c.width = c.height = 48;
      c.getContext('2d')!.drawImage(canvas, x0 + CELL / 2 - r, y0 + CELL * 0.5 - r, r * 2, r * 2, 0, 0, 48, 48);
      return c.toDataURL();
    },
  });
  return {
    update,
    /** the visible frames in screen px (for picking and the tap card's zoom) */
    frames: () => list,
    dispose() {
      dropHandle();
      window.removeEventListener('obolo:frame-shape', onShape);
      window.removeEventListener('meadow:cardopen', onOpen);
      window.removeEventListener('meadow:cardclose', onClose);
    },
  };
}
