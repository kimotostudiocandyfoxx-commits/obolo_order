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

/** the arm's cross-section near a point (cell pixels): the shorter opaque run (across / up) and the median bark colour on it */
function armAt(px: Uint8ClampedArray, x: number, y: number) {
  const at = (i: number, j: number) => (j * CELL + i) * 4;
  const xi = Math.round(Math.min(CELL - 1, Math.max(0, x))), yi = Math.round(Math.min(CELL - 1, Math.max(0, y)));
  const run = (dx: number, dy: number) => {
    let n = 0;
    for (let i = xi, j = yi; i >= 0 && j >= 0 && i < CELL && j < CELL && px[at(i, j) + 3] > 128; i += dx, j += dy) n++;
    return n;
  };
  const h = run(1, 0) + run(-1, 0), v = run(0, 1) + run(0, -1);
  const cols: [number, number, number][] = [];
  for (let k = -20; k <= 20; k++) {
    const i = xi + k;
    if (i < 0 || i >= CELL) continue;
    const q = at(i, yi);
    if (px[q + 3] < 200) continue;
    const [, sat, l] = rgb2hsl(px[q] / 255, px[q + 1] / 255, px[q + 2] / 255);
    if (l > 0.35 && l < 0.85 && sat > 0.15) cols.push([px[q], px[q + 1], px[q + 2]]);
  }
  cols.sort((p, q) => p[0] + p[1] + p[2] - (q[0] + q[1] + q[2]));
  const m = cols[cols.length >> 1] ?? [200, 150, 100];
  return { thick: Math.max(8, Math.min(h || 99, v || 99)), col: '#' + m.map((c) => c.toString(16).padStart(2, '0')).join('') };
}

/** the connector: an instanced tapered bark tube bent along a quadratic curve given per instance (trunk point -> control -> the sprite's
 *  arm end), built in the vertex shader so it follows the camera-facing card every frame; a back-face hull gives it the soft outline */
function connectorMat(keep: <T extends { dispose(): void }>(x: T) => T, outline: boolean) {
  const m = outline
    ? bend(new THREE.MeshBasicMaterial({ color: new THREE.Color('#6b4a30'), side: THREE.BackSide }), 'ucon-o')
    : bend(new THREE.MeshBasicMaterial({ color: 0xffffff }), 'ucon'); // unlit like the painted sprite arm it continues, shaded by hand below
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    sh.vertexShader =
      `attribute vec3 aP0;
varying float vShadeT;
attribute vec3 aP1;
attribute vec3 aP2;
attribute vec2 aR;
vec3 tubeRad(float tt, float an) {
  vec3 tg = normalize(2.0 * (1.0 - tt) * (aP1 - aP0) + 2.0 * tt * (aP2 - aP1));
  vec3 rf = abs(tg.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 n1 = normalize(cross(tg, rf)), b1 = cross(tg, n1);
  return cos(an) * n1 + sin(an) * b1;
}
` +
      sh.vertexShader
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = tubeRad(position.x, position.y);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif')
        .replace(
          '#include <begin_vertex>',
          `float tt = position.x, uu = 1.0 - tt;
  vec3 radv = tubeRad(tt, position.y);
  float rr = mix(aR.x, aR.y, smoothstep(0.0, 1.0, tt)) * (1.0 + 0.3 * (1.0 - smoothstep(0.0, 0.2, tt)))${outline ? ' + 0.03' : ''};
  vec3 transformed = uu * uu * aP0 + 2.0 * uu * tt * aP1 + tt * tt * aP2 + radv * rr;
  vShadeT = 0.8 + 0.2 * radv.y;`,
        );
    if (!outline) sh.fragmentShader = 'varying float vShadeT;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vShadeT;');
    prev?.call(m, sh, r);
  };
  const k0 = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => k0() + (outline ? 'uconO' : 'uconT');
  return keep(m);
}
function connectorGeo(seg = 12, rad = 6) {
  const pos: number[] = [], idx: number[] = [];
  for (let j = 0; j <= seg; j++) for (let k = 0; k <= rad; k++) pos.push(j / seg, (k / rad) * Math.PI * 2, 0);
  for (let j = 0; j < seg; j++)
    for (let k = 0; k < rad; k++) {
      const a = j * (rad + 1) + k, b = a + 1, c = a + rad + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0), 3));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  return g;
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
  c.height = CELL * 4;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  const font = (n: number) => `900 ${n}px "M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif`;
  const accents: string[] = [];
  const anchors: { ax: number; ay: number; thick: number; col: string; mir: boolean }[] = [];
  trees.forEach((t, i) => {
    const v = i % 6, im = imgs[v]!;
    let a = assets[ids[v]];
    const k = (CELL * 0.98) / Math.max(im.width, im.height);
    const dw = im.width * k, dh = im.height * k;
    const ox = (i % 4) * CELL, oy = Math.floor(i / 4) * CELL;
    const x0 = ox + (CELL - dw) / 2, y0 = oy + CELL - dh - 2;
    // each tree has two cells: the art as drawn (cell i, fan to the right of the trunk) and mirrored (cell 8 + i, fan to the left); the card
    // picks the one whose fan points toward the middle of the screen (client R116: fans ran off the screen edge). The word is never mirrored.
    g.drawImage(im, x0, y0, dw, dh);
    const a0 = a;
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
    // the mirrored copy (after the recolour)
    const mo = 8 + i, mx = (mo % 4) * CELL, my = Math.floor(mo / 4) * CELL;
    g.save();
    g.translate(mx + CELL, my);
    g.scale(-1, 1);
    g.drawImage(c, ox, oy, CELL, CELL, 0, 0, CELL, CELL);
    g.restore();
    const dM = g.getImageData(mx, my, CELL, CELL);
    const pair: (typeof anchors)[number][] = [];
    for (const mir of [false, true]) {
    a = mir ? { ...a0, fan: { ...a0.fan, cx: 1 - a0.fan.cx, rotDeg: -a0.fan.rotDeg }, anchor: { x: 1 - a0.anchor.x, y: a0.anchor.y } } : a0;
    const cox = mir ? mx : ox, coy = mir ? my : oy;
    const x0c = mir ? mx + (CELL - dw) / 2 : x0, y0c = mir ? my + CELL - dh - 2 : y0;
    // the word, in the fan face (rotated with it), fitted to the face
    const f = a.fan;
    const cx = x0c + f.cx * dw, cy = y0c + f.cy * dh, rx = f.rx * dw, ry = f.ry * dh;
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
    // the arm at its cut end: thickness (cell fraction) and its bark colour, for the connector that grows from the trunk
    const axp = x0c - cox + a.anchor.x * dw, ayp = y0c - coy + a.anchor.y * dh;
    const arm = armAt((mir ? dM : d).data, axp + (mir ? -1 : 1) * CELL * 0.03, ayp - CELL * 0.045);
    pair.push({ ax: axp / CELL, ay: ayp / CELL, thick: arm.thick / CELL, col: arm.col, mir });
    }
    anchors.push(pair[0], pair[1]);
  });
  const tex = keep(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const n = trees.length;
  const geo = keep(new THREE.PlaneGeometry(1, 1));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aCell', aCell);
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide }), 'ufs'));
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev?.call(mat, sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (uv + vec2(mod(aCell, 4.0), 3.0 - floor(aCell / 4.0))) * vec2(0.25, 0.25);\n#endif');
    };
    const k0 = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => k0() + 'ufs';
  }
  const cards = new THREE.InstancedMesh(geo, mat, n);
  cards.frustumCulled = false;
  const group = new THREE.Group();
  group.add(cards);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  /** card size (world units; the fan reads at ~1/8 of the screen); the card is slid PULL units along the line to the camera (same place on
   *  screen, in front of the leaves). Client R116: the fan hangs in clear air BESIDE the crown, and a longer arm grows to it from the trunk
   *  just above the root flare (ROOT_Y), as a tapered bark connector that starts at the sprite arm's own thickness. */
  const S = 4.2, PULL = 3.6, ROOT_Y = 1.1, OUT = 1.2, ANCHOR_Y = 2.45;
  const st = trees.map((t) => ({ yaw: 0, t, mir: t.x > 0 }));
  // connectors: one tube + one outline hull, instanced (2 draws)
  const cg = keep(connectorGeo());
  const aP0 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), aP1 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const aP2 = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), aR = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
  for (const [k, v] of [['aP0', aP0], ['aP1', aP1], ['aP2', aP2], ['aR', aR]] as const) cg.setAttribute(k, v);
  const tubes = new THREE.InstancedMesh(cg, connectorMat(keep, false), n);
  const hulls = new THREE.InstancedMesh(cg, connectorMat(keep, true), n);
  tubes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  const cc = new THREE.Color();
  for (let i = 0; i < n; i++) (tubes.setMatrixAt(i, new THREE.Matrix4()), hulls.setMatrixAt(i, new THREE.Matrix4()), tubes.setColorAt(i, cc.set(anchors[2 * i].col)));
  for (const im of [tubes, hulls]) (im.frustumCulled = false), group.add(im);
  group.remove(cards);
  group.add(cards);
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
        // the fan points toward the screen's middle: mirrored when the tree stands right of the camera (with a dead band, so it rarely flips)
        const rel = (t.x - camX) * rx + (t.z - camZ) * rz;
        if (rel > 2) s.mir = true;
        else if (rel < -2) s.mir = false;
        const mir = s.mir;
        const { ax, ay, thick } = anchors[2 * i + (mir ? 1 : 0)];
        aCell.setX(i, mir ? 8 + i : i);
        const side = mir ? -1 : 1;
        const lx = (ax - 0.5) * S, ly = (0.5 - ay) * S;
        const bob = Math.sin(time * 1.7 + i * 1.3) * 0.06;
        // the arm's end (the sprite's anchor) beside the crown, a little in front of the trunk, then slid toward the camera
        const bx = t.x + fx * 0.6 + rx * side * OUT, by = ANCHOR_Y + bob, bz = t.z + fz * 0.6 + rz * side * OUT;
        const vx = camX - bx, vy = camY - by, vz = camZ - bz, vl = Math.hypot(vx, vy, vz) || 1;
        const k = PULL / vl;
        const sk = 1 - k;
        const ex = bx + vx * k, ey = by + vy * k, ez = bz + vz * k; // where the sprite's anchor shows
        p.set(ex - rx * lx * sk, ey - ly * sk, ez - rz * lx * sk);
        q.setFromEuler(e.set(0, s.yaw, 0, 'YXZ'));
        cards.setMatrixAt(i, m.compose(p, q, sc.set(S * sk, S * sk, 1)));
        // the connector: from the trunk's camera side just above the root, out and then up into the arm's cut end (a little past it, hidden
        // behind the sprite), radius = the sprite arm's own half thickness, a touch fuller at the trunk
        const r1 = Math.min(0.2, thick * S * sk * 0.5);
        const p0 = [t.x + fx * 0.42 + rx * side * 0.25, ROOT_Y, t.z + fz * 0.42 + rz * side * 0.25];
        // a little into the arm (up and outward in the card plane) and just behind the card, so the sprite covers the joint
        const bk = 0.15 / vl;
        const p2 = [ex + rx * side * r1 * 0.6 - vx * bk, ey + r1 * 0.9 - vy * bk, ez + rz * side * r1 * 0.6 - vz * bk];
        // out and gently up from the trunk, then up into the arm (a soft S, never a flat log)
        const p1 = [p0[0] * 0.45 + p2[0] * 0.55, p0[1] * 0.75 + p2[1] * 0.25, p0[2] * 0.45 + p2[2] * 0.55];
        aP0.setXYZ(i, p0[0], p0[1], p0[2]);
        aP1.setXYZ(i, p1[0], p1[1], p1[2]);
        aP2.setXYZ(i, p2[0], p2[1], p2[2]);
        aR.setXY(i, r1 * 1.15, r1 * 0.92);
      });
      cards.instanceMatrix.needsUpdate = true;
      aCell.needsUpdate = true;
      aP0.needsUpdate = aP1.needsUpdate = aP2.needsUpdate = aR.needsUpdate = true;
    },
    stats() {
      return { draws: 3, tris: n * 2 + 2 * n * ((cg.index?.count ?? 0) / 3) };
    },
  };
}
