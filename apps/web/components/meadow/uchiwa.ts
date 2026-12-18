import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bend, toon } from './look';

/**
 * Oshi uchiwa on the 8 pushed trees (client 2026-12-18; designs design/style-ac/planetmini/rounds/r64-oshi-tree-uchiwa-u1-u3.jpg, u4-u6.jpg).
 * Same base tree for all; only the add-on differs:
 *   u1 curly branch holding a round fan high above the crown · u2 two stubby arms hugging a heart fan (lilac ruffle) · u3 a brown
 *   tendril with a clover hand holding a star fan · u4 a curled root-palm holding a round fan at the crown edge · u5 a side branch holding
 *   a rosette fan with ribbons · u6 two leafy sprouts holding a square sign.
 * Arms: bark-coloured tubes (+ small green leaves / clover) in ONE vertex-coloured material, one instanced draw per variant.
 * Fans: ONE instanced draw of cards from a canvas atlas (one cell per tree: the fan shape, its rim, cream backing, the category word, the
 * handle); each card turns (yaw only, smoothed) toward the player so the word reads from anywhere. Units: 1 = the tree's height.
 */
export type Variant = 0 | 1 | 2 | 3 | 4 | 5;
const BARK = new THREE.Color('#c98a4a');
const LEAF = new THREE.Color('#79c25a');

function tint(g: THREE.BufferGeometry, c: THREE.Color) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g.index ? g.toNonIndexed() : g;
}
const tube = (pts: [number, number, number][], r0: number, r1: number, seg = 12) => {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const g = new THREE.TubeGeometry(curve, seg, 1, 6, false);
  // taper the radius from r0 to r1 along the length
  const pos = g.attributes.position as THREE.BufferAttribute, nrm = g.attributes.normal as THREE.BufferAttribute;
  const ring = 7;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = r0 + (r1 - r0) * t, c = curve.getPointAt(Math.min(1, t));
    for (let k = 0; k < ring; k++) {
      const j = i * ring + k;
      pos.setXYZ(j, c.x + nrm.getX(j) * r, c.y + nrm.getY(j) * r, c.z + nrm.getZ(j) * r);
    }
  }
  return tint(g, BARK);
};
const blob = (r: number, x: number, y: number, z: number, c: THREE.Color, sx = 1, sy = 1, sz = 1) => {
  const g = new THREE.SphereGeometry(r, 7, 5);
  g.scale(sx, sy, sz);
  g.translate(x, y, z);
  return tint(g, c);
};
const leaf = (x: number, y: number, z: number, rot: number) => {
  const g = new THREE.SphereGeometry(0.035, 6, 4);
  g.scale(1.7, 0.45, 1);
  g.rotateZ(rot);
  g.translate(x, y, z);
  return tint(g, LEAF);
};

/** per variant: the arm geometry (tree-local, +z = toward the yard) and the hand point where the fan's handle starts */
export const VARIANTS: { arms: () => THREE.BufferGeometry; hand: [number, number, number]; shape: 'round' | 'heart' | 'star' | 'rosette' | 'square'; size: number }[] = [
  { // u1 classic high cheerer: a curly branch out of the crown's top, the fan held high
    arms: () => mergeGeometries([tube([[0.08, 0.78, 0.05], [0.2, 0.9, 0.1], [0.26, 1.0, 0.12], [0.2, 1.06, 0.13], [0.23, 1.12, 0.14]], 0.03, 0.018)]),
    hand: [0.23, 1.12, 0.14], shape: 'round', size: 0.36,
  },
  { // u2 heartfelt double-waver: two stubby arms from the trunk hugging a heart fan in front
    arms: () => mergeGeometries([
      tube([[-0.08, 0.3, 0.03], [-0.1, 0.36, 0.12], [-0.035, 0.4, 0.17]], 0.03, 0.022, 8),
      tube([[0.08, 0.3, 0.03], [0.1, 0.36, 0.12], [0.035, 0.4, 0.17]], 0.03, 0.022, 8),
      blob(0.028, -0.03, 0.4, 0.17, BARK), blob(0.028, 0.03, 0.4, 0.17, BARK),
    ]),
    hand: [0, 0.38, 0.18], shape: 'heart', size: 0.34,
  },
  { // u3 leafy-mitten tendril: a brown tendril curling out from the trunk's side, a clover hand, a star fan
    arms: () => mergeGeometries([
      tube([[0.07, 0.22, 0.02], [0.2, 0.18, 0.08], [0.32, 0.24, 0.1], [0.36, 0.36, 0.12]], 0.025, 0.016),
      blob(0.03, 0.36, 0.37, 0.12, LEAF), blob(0.026, 0.39, 0.34, 0.12, LEAF), blob(0.026, 0.33, 0.34, 0.13, LEAF),
    ]),
    hand: [0.36, 0.39, 0.12], shape: 'star', size: 0.32,
  },
  { // u4 curled root-palm: a root curling up along the trunk to the crown's edge, an open palm
    arms: () => mergeGeometries([
      tube([[0.09, 0.02, 0.06], [0.16, 0.12, 0.12], [0.14, 0.3, 0.16], [0.17, 0.48, 0.2]], 0.035, 0.022),
      blob(0.04, 0.17, 0.5, 0.2, BARK, 1.2, 0.6, 1),
    ]),
    hand: [0.17, 0.52, 0.2], shape: 'round', size: 0.34,
  },
  { // u5 ribboned side-waver: a side branch with two small leaves, a rosette fan (ribbons are painted on the card)
    arms: () => mergeGeometries([
      tube([[0.06, 0.42, 0.02], [0.18, 0.46, 0.06], [0.3, 0.5, 0.1]], 0.028, 0.02, 8),
      leaf(0.2, 0.49, 0.07, 0.6), leaf(0.25, 0.45, 0.09, -0.5), blob(0.026, 0.3, 0.5, 0.1, BARK),
    ]),
    hand: [0.3, 0.52, 0.1], shape: 'rosette', size: 0.34,
  },
  { // u6 sprout-clasp podium: two leafy sprouts from the trunk's front holding a square sign between them
    arms: () => mergeGeometries([
      tube([[-0.05, 0.38, 0.05], [-0.07, 0.46, 0.12], [-0.05, 0.53, 0.15]], 0.022, 0.016, 8),
      tube([[0.05, 0.38, 0.05], [0.07, 0.46, 0.12], [0.05, 0.53, 0.15]], 0.022, 0.016, 8),
      leaf(-0.06, 0.54, 0.15, 0.4), leaf(0.06, 0.54, 0.15, -0.4),
    ]),
    hand: [0, 0.5, 0.16], shape: 'square', size: 0.32,
  },
];

const RIMS = ['#e8607a', '#b38ee8', '#f2b63c', '#5fb4c9', '#7cc48a', '#ef7d4a'];
/** draw one fan card (cell 256 x 384): shape with a coloured rim, cream face, the word, and the wooden handle below */
function drawFan(g: CanvasRenderingContext2D, ox: number, oy: number, shape: string, word: string, rim: string) {
  const cx = ox + 128, cy = oy + 128, R = 104;
  g.save();
  // handle
  g.fillStyle = '#d9a466';
  g.strokeStyle = '#7a5233';
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(cx - 11, cy + 70, 22, 180, 8);
  g.fill();
  g.stroke();
  const path = () => {
    g.beginPath();
    if (shape === 'heart') {
      g.moveTo(cx, cy + R * 0.95);
      g.bezierCurveTo(cx - R * 1.35, cy + R * 0.1, cx - R * 0.9, cy - R * 1.05, cx, cy - R * 0.45);
      g.bezierCurveTo(cx + R * 0.9, cy - R * 1.05, cx + R * 1.35, cy + R * 0.1, cx, cy + R * 0.95);
    } else if (shape === 'star') {
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? R * 0.62 : R * 1.02;
        g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    } else if (shape === 'square') g.roundRect(cx - R * 0.98, cy - R * 0.78, R * 1.96, R * 1.56, 22);
    else if (shape === 'rosette') {
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2, r = R * (0.94 + 0.07 * Math.sin(a * 16));
        g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
    } else g.arc(cx, cy, R, 0, Math.PI * 2);
    g.closePath();
  };
  if (shape === 'rosette') {
    // ribbons below
    g.fillStyle = '#9fd6a8';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(cx + s * 10, cy + 60);
      g.lineTo(cx + s * 52, cy + 168);
      g.lineTo(cx + s * 30, cy + 160);
      g.lineTo(cx + s * 22, cy + 176);
      g.closePath();
      g.fill();
    }
  }
  path();
  g.fillStyle = rim;
  g.fill();
  g.lineWidth = 5;
  g.strokeStyle = '#6b4a2e';
  g.stroke();
  // cream face inset
  g.save();
  g.translate(cx, cy);
  g.scale(0.82, 0.82);
  g.translate(-cx, -cy);
  path();
  g.fillStyle = '#fff8ea';
  g.fill();
  g.restore();
  // the word (fits up to ~5 characters)
  g.fillStyle = '#4a3020';
  let fs = 64;
  const font = (n: number) => `900 ${n}px "M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif`;
  g.font = font(fs);
  while (g.measureText(word).width > R * 1.45 && fs > 26) g.font = font((fs -= 2));
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(word, cx, cy + (shape === 'heart' ? -6 : 2));
  g.restore();
}

export function createUchiwa(keep: <T extends { dispose(): void }>(x: T) => T, trees: { x: number; z: number; h: number; word: string; yaw: number; rim?: string }[]) {
  const group = new THREE.Group();
  const n = trees.length;
  const variantOf = (i: number) => (i % 6) as Variant;
  // arms: one instanced mesh per variant used
  const armMat = keep(toon({ vertexColors: true }, 'uarm'));
  const perVariant: THREE.InstancedMesh[] = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  for (let v = 0; v < 6; v++) {
    const list = trees.map((t, i) => ({ t, i })).filter(({ i }) => variantOf(i) === v);
    if (!list.length) continue;
    const im = new THREE.InstancedMesh(keep(VARIANTS[v].arms()), armMat, list.length);
    list.forEach(({ t }, k) => im.setMatrixAt(k, m.compose(p.set(t.x, 0, t.z), q.setFromEuler(e.set(0, t.yaw, 0)), sc.set(t.h, t.h, t.h))));
    im.frustumCulled = false;
    perVariant.push(im);
    group.add(im);
  }
  // fan cards: an atlas with one cell per tree (4 x 2 cells of 256 x 384)
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 768;
  const g = c.getContext('2d')!;
  trees.forEach((t, i) => drawFan(g, (i % 4) * 256, Math.floor(i / 4) * 384, VARIANTS[variantOf(i)].shape, t.word, t.rim ?? RIMS[i % RIMS.length]));
  const tex = keep(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const geo = keep(new THREE.PlaneGeometry(1, 1.5).translate(0, 0.75, 0));
  const aCell = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
  geo.setAttribute('aCell', aCell);
  trees.forEach((_, i) => aCell.setX(i, i));
  const mat = keep(bend(new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }), 'ufan'));
  {
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      prev?.call(mat, sh, r);
      sh.vertexShader = 'attribute float aCell;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv = (vec2(uv.x, uv.y) + vec2(mod(aCell, 4.0), 1.0 - floor(aCell / 4.0))) * vec2(0.25, 0.5);\n#endif');
    };
    const k0 = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => k0() + 'ufan';
  }
  const fans = new THREE.InstancedMesh(geo, mat, n);
  fans.frustumCulled = false;
  group.add(fans);
  // hand points in world space (the fan's handle starts there; the card is anchored at its bottom)
  const hands = trees.map((t, i) => {
    const [hx, hy, hz] = VARIANTS[variantOf(i)].hand;
    const v = new THREE.Vector3(hx, hy, hz).multiplyScalar(t.h).applyAxisAngle(new THREE.Vector3(0, 1, 0), t.yaw);
    return { x: t.x + v.x, y: v.y, z: t.z + v.z, s: VARIANTS[variantOf(i)].size * t.h * 1.45, yaw: t.yaw };
  });
  return {
    group,
    /** the fans turn (yaw only, smoothly) toward the camera, so the word always reads the right way round */
    update(px: number, pz: number, dt: number) {
      hands.forEach((h, i) => {
        const want = Math.atan2(px - h.x, pz - h.z);
        let d = want - h.yaw;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        h.yaw += d * Math.min(1, dt * 4);
        // the card's bottom (handle end) sits a little below the hand
        fans.setMatrixAt(i, m.compose(p.set(h.x, h.y - h.s * 0.45, h.z), q.setFromEuler(e.set(0, h.yaw, 0)), sc.set(h.s, h.s, h.s)));
      });
      fans.instanceMatrix.needsUpdate = true;
    },
    stats() {
      let tris = fans.count * 2;
      for (const im of perVariant) tris += ((im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3) * im.count;
      return { draws: perVariant.length + 1, tris };
    },
  };
}
