import * as THREE from 'three';
import { bend } from './look';

/**
 * The oshi trees' cheering fans as painted CUT-OUT SPRITES (client R115: the procedural arms / fans looked cheap next to the design sheets
 * r64-oshi-tree-uchiwa-u1..u6). Art: public/lab/meadow/uchiwa/u1..u6.webp (arm + fan, blank cream face) + uchiwa.json (fan ellipse / rect,
 * the arm's trunk anchor; normalised, y down). One canvas atlas (4 x 2 cells of 512) holds each tree's sprite with its category word
 * written into the fan face; one instanced draw of 8 camera-facing cards anchored on the trunks (yaw toward the camera, a gentle bob).
 * Variants go round the trees u1..u6, u1, u2; the repeats (and the green u5, which would vanish on the meadow) get their rim recoloured
 * (hue turned only on pixels near the rim's own hue, so the brown arms stay). Each tree's accent = its fan rim colour, measured from the
 * atlas, so the butterflies round a tree wear the colour of its fan.
 */
type Asset = { file: string; size: [number, number]; fan: { cx: number; cy: number; rx: number; ry: number; rotDeg: number; rect: [number, number, number, number] }; anchor: { x: number; y: number } };
const BASE = '/lab/meadow/uchiwa/';
/** per tree: the rim hue to turn to (deg), or null to keep the art's own colour */
const RECOLOUR: (number | null)[] = [null, null, null, null, 212, null, 268, 332];
const CELL = 512;

function rgb2hsl(r: number, g: number, b: number): [number, number, number] {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h: number, s: number, l: number): [number, number, number] {
  const c = new THREE.Color().setHSL(((h % 360) + 360) % 360 / 360, s, l, THREE.SRGBColorSpace);
  const o = { r: 0, g: 0, b: 0 };
  c.getRGB(o, THREE.SRGBColorSpace);
  return [o.r, o.g, o.b];
}
const hueDist = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/** the rim colour: saturated pixels on a ring just outside the fan face */
function rimColour(px: Uint8ClampedArray, W: number, x0: number, y0: number, dw: number, dh: number, a: Asset) {
  const f = a.fan, cols: [number, number, number, number][] = [];
  for (let i = 0; i < 360; i += 2)
    for (const s of [1.1, 1.14, 1.18]) {
      const t = (i * Math.PI) / 180;
      const x = Math.round(x0 + (f.cx + f.rx * s * Math.cos(t)) * dw), y = Math.round(y0 + (f.cy + f.ry * s * Math.sin(t)) * dh);
      const k = (y * W + x) * 4;
      if (x < 0 || y < 0 || x >= W || px[k + 3] < 200) continue;
      const [h, sat, l] = rgb2hsl(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255);
      if (sat > 0.3 && l > 0.3 && l < 0.85) cols.push([h, px[k], px[k + 1], px[k + 2]]);
    }
  if (!cols.length) return null;
  cols.sort((p, q) => p[0] - q[0]);
  const m = cols[cols.length >> 1];
  return { hue: m[0], hex: '#' + [m[1], m[2], m[3]].map((v) => v.toString(16).padStart(2, '0')).join('') };
}

export async function createUchiwaSprites(
  keep: <T extends { dispose(): void }>(x: T) => T,
  trees: { x: number; z: number; h: number; word: string }[],
) {
  let assets: Record<string, Asset>;
  try {
    assets = (await (await fetch(BASE + 'uchiwa.json')).json()).assets;
  } catch {
    return null;
  }
  const ids = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'];
  const imgs = await Promise.all(ids.map((id) => new Promise<HTMLImageElement | null>((ok) => {
    const im = new Image();
    im.onload = () => ok(im);
    im.onerror = () => ok(null);
    im.src = BASE + assets[id].file;
  })));
  if (imgs.some((x) => !x)) return null;
  await document.fonts?.ready;
  const c = document.createElement('canvas');
  c.width = CELL * 4;
  c.height = CELL * 2;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const font = (n: number) => `900 ${n}px "M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif`;
  const accents: string[] = [];
  const anchors: { ax: number; ay: number }[] = [];
  trees.forEach((t, i) => {
    const v = i % 6, im = imgs[v]!;
    let a = assets[ids[v]];
    const k = (CELL * 0.98) / Math.max(im.width, im.height);
    const dw = im.width * k, dh = im.height * k;
    const ox = (i % 4) * CELL, oy = Math.floor(i / 4) * CELL;
    const x0 = ox + (CELL - dw) / 2, y0 = oy + CELL - dh - 2;
    // trees on the east side hold their fan the other way (toward the plaza, not off the screen edge): the art is mirrored, the word is not
    const mir = t.x > 6;
    if (mir) {
      g.save();
      g.translate(x0 + dw, y0);
      g.scale(-1, 1);
      g.drawImage(im, 0, 0, dw, dh);
      g.restore();
    } else g.drawImage(im, x0, y0, dw, dh);
    const a0 = a;
    a = mir ? { ...a0, fan: { ...a0.fan, cx: 1 - a0.fan.cx, rotDeg: -a0.fan.rotDeg }, anchor: { x: 1 - a0.anchor.x, y: a0.anchor.y } } : a0;
    let d = g.getImageData(ox, oy, CELL, CELL);
    let rim = rimColour(d.data, CELL, x0 - ox, y0 - oy, dw, dh, a);
    const to = RECOLOUR[i];
    if (rim && to != null) {
      // turn the rim (and same-hued trims) to the new hue; the brown arm, the cream face and the outline stay
      const p = d.data;
      for (let q = 0; q < p.length; q += 4) {
        if (p[q + 3] < 8) continue;
        const [h, s, l] = rgb2hsl(p[q] / 255, p[q + 1] / 255, p[q + 2] / 255);
        if (s < 0.22 || hueDist(h, rim.hue) > 34) continue;
        const [r2, g2, b2] = hsl2rgb(h - rim.hue + to, Math.min(1, s * 1.05), l);
        p[q] = r2 * 255;
        p[q + 1] = g2 * 255;
        p[q + 2] = b2 * 255;
      }
      g.putImageData(d, ox, oy);
      d = g.getImageData(ox, oy, CELL, CELL);
      rim = rimColour(d.data, CELL, x0 - ox, y0 - oy, dw, dh, a);
    }
    accents.push(rim?.hex ?? '#ef6f8e');
    // the word, in the fan face (rotated with it), fitted to the face
    const f = a.fan;
    const cx = x0 + f.cx * dw, cy = y0 + f.cy * dh, rx = f.rx * dw, ry = f.ry * dh;
    g.save();
    g.translate(cx, cy);
    g.rotate((f.rotDeg * Math.PI) / 180);
    let fs = Math.round(ry * 0.85);
    g.font = font(fs);
    while ((g.measureText(t.word).width > rx * (v === 1 ? 1.05 : v === 2 || v === 4 ? 1.2 : 1.45) || fs > ry * 0.85) && fs > 14) g.font = font((fs -= 2));
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = Math.max(3, fs * 0.12);
    g.strokeStyle = 'rgba(255,250,238,0.95)';
    g.strokeText(t.word, 0, fs * 0.04);
    g.fillStyle = '#4a3020';
    g.fillText(t.word, 0, fs * 0.04);
    g.restore();
    anchors.push({ ax: (x0 - ox + a.anchor.x * dw) / CELL, ay: (y0 - oy + a.anchor.y * dh) / CELL });
  });
  const tex = keep(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const n = trees.length;
  const geo = keep(new THREE.PlaneGeometry(1, 1));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aCell', aCell);
  trees.forEach((_, i) => aCell.setX(i, i));
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide }), 'ufs'));
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev?.call(mat, sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, 4.0), 1.0 - floor(aCell / 4.0))) * vec2(0.25, 0.5);\n#endif');
    };
    const k0 = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => k0() + 'ufs';
  }
  const cards = new THREE.InstancedMesh(geo, mat, n);
  cards.frustumCulled = false;
  const group = new THREE.Group();
  group.add(cards);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  /** card size (world units; the fan reads at ~1/8 of the screen), the arm's root height on the trunk (x tree height), and how far the
   *  card is slid along the line to the camera: it keeps its place on screen but comes in front of the crown (never cut by the leaves) */
  const S = 5.4, ROOT = 0.34, PULL = 3.6;
  const st = trees.map((t) => ({ yaw: 0, t }));
  let time = 0;
  return {
    group,
    accents,
    update(camX: number, camZ: number, dt: number, camY = 20) {
      time += dt;
      st.forEach((s, i) => {
        const t = s.t;
        const want = Math.atan2(camX - t.x, camZ - t.z);
        let d = want - s.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        s.yaw += d * Math.min(1, dt * 4);
        const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
        const { ax, ay } = anchors[i];
        const lx = (ax - 0.5) * S, ly = (0.5 - ay) * S;
        const bob = Math.sin(time * 1.7 + i * 1.3) * 0.08;
        // the arm's root: on the trunk's camera side, slid toward the camera
        const bx = t.x + fx * 0.5, by = t.h * ROOT, bz = t.z + fz * 0.5;
        const vx = camX - bx, vy = camY - by, vz = camZ - bz, vl = Math.hypot(vx, vy, vz) || 1;
        const k = PULL / vl;
        const sk = 1 - k;
        p.set(bx + vx * k - rx * lx * sk, by + vy * k - ly * sk + bob, bz + vz * k - rz * lx * sk);
        q.setFromEuler(e.set(0, s.yaw, Math.sin(time * 1.1 + i) * 0.025, 'YXZ'));
        cards.setMatrixAt(i, m.compose(p, q, sc.set(S * sk, S * sk, 1)));
      });
      cards.instanceMatrix.needsUpdate = true;
    },
    stats() {
      return { draws: 1, tris: n * 2 };
    },
  };
}
