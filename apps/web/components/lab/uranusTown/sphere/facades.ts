import * as THREE from 'three';
import { FACADE_D, FACADES, type FacadeSpec } from '@/lib/trip3d/world/facadeKit';
import { addSmoothNormals } from './paint';
import { col, jit, newMesh, quad, rod, sphere, tri, type Mesh } from './balloonHouse';

/**
 * The facade kit of the shopping streets (client 2026-12-16): 8 pastel storefront modules (narrow / normal / wide, 2-3 storeys; balloon-dome,
 * gabled or flat roofs) that stand side by side along the streets. Each has a big arched DISPLAY WINDOW full of goods and a door, a scalloped
 * striped awning with a row of little lights, a hanging sign, arched upper windows with shutters and flower boxes, and some a balloon bouquet.
 * The front is +z (toward the street), the module's centre is x = 0, its floor y = 0, and it spans z from −D/2 (back) to +D/2 (front).
 * Flat per-face pastel colours + the painted brush texture (as the balloon houses); per-instance hue / value drift gives each its own colour.
 */
const GOODS = ['#f08aa4', '#7fc9b4', '#b49ce6', '#f4c75c', '#6fb0e0', '#fbe9b5', '#f4a074'];

function build(spec: FacadeSpec, k: number): THREE.BufferGeometry {
  const m = newMesh();
  const W = spec.w;
  const H = spec.h;
  const D = FACADE_D;
  const f = D / 2;
  const wall = col(spec.wall);
  const cream = col('#fff4e4');
  const gold = col('#ffe2a0');
  const wood = col('#b98055');
  const [aw1, aw2] = spec.awning.map(col);
  const xl = -W / 2;
  const xr = W / 2;
  m.bodyUv = (p) => [p[0] * 0.35 + 0.5, p[1] * 0.35];
  // --- the walls: front, sides, back (plain), with a stone plinth and a cream cornice
  quad(m, [xl, 0.45, f], [xr, 0.45, f], [xr, H, f], [xl, H, f], wall);
  quad(m, [xr, 0, f], [xr, 0, -f], [xr, H, -f], [xr, H, f], jit(wall, 1, 0.04));
  quad(m, [xl, 0, -f], [xl, 0, f], [xl, H, f], [xl, H, -f], jit(wall, 2, 0.04));
  quad(m, [xr, 0, -f], [xl, 0, -f], [xl, H, -f], [xr, H, -f], jit(wall, 3, 0.05));
  m.bodyUv = null;
  quad(m, [xl, 0, f + 0.03], [xr, 0, f + 0.03], [xr, 0.45, f + 0.03], [xl, 0.45, f + 0.03], col('#e6d7bd'));
  quad(m, [xl - 0.06, H - 0.35, f + 0.08], [xr + 0.06, H - 0.35, f + 0.08], [xr + 0.06, H, f + 0.08], [xl - 0.06, H, f + 0.08], cream);
  quad(m, [xl - 0.06, H, f + 0.08], [xr + 0.06, H, f + 0.08], [xr + 0.06, H, -f], [xl - 0.06, H, -f], jit(cream, 5, 0.03));
  // --- the storefront: a big arched display window (left) and a door (right)
  const winW = W * 0.52;
  const wx0 = xl + 0.28;
  const wx1 = wx0 + winW;
  const wy0 = 0.7;
  const wy1 = 2.45;
  const arch = (x0: number, x1: number, y0: number, y1: number, z: number, c: THREE.Color, segs = 6) => {
    const cx = (x0 + x1) / 2;
    const r = (x1 - x0) / 2;
    const yTop = y1 - r;
    quad(m, [x0, y0, z], [x1, y0, z], [x1, yTop, z], [x0, yTop, z], c);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI;
      const a1 = ((i + 1) / segs) * Math.PI;
      tri(m, [cx, yTop, z], [cx + Math.cos(a0) * r, yTop + Math.sin(a0) * r, z], [cx + Math.cos(a1) * r, yTop + Math.sin(a1) * r, z], c);
    }
  };
  arch(wx0 - 0.1, wx1 + 0.1, wy0 - 0.1, wy1 + 0.1, f + 0.06, cream);
  arch(wx0, wx1, wy0, wy1, f + 0.09, gold);
  // the goods behind the glass: two shelves with little coloured things (boxes, balls, bags)
  for (const [sy, n] of [[1.05, 5], [1.75, 4]] as [number, number][]) {
    quad(m, [wx0, sy, f + 0.1], [wx1, sy, f + 0.1], [wx1, sy + 0.05, f + 0.1], [wx0, sy + 0.05, f + 0.1], col('#e6c58a'));
    for (let i = 0; i < n; i++) {
      const gx = wx0 + ((i + 0.5) / n) * winW;
      const c = col(GOODS[(i * 3 + k + (sy > 1.5 ? 2 : 0)) % GOODS.length]);
      const gw = 0.2 + ((i + k) % 3) * 0.05;
      const gh = 0.28 + ((i * 2 + k) % 3) * 0.08;
      quad(m, [gx - gw, sy + 0.05, f + 0.115], [gx + gw, sy + 0.05, f + 0.115], [gx + gw, sy + 0.05 + gh, f + 0.115], [gx - gw, sy + 0.05 + gh, f + 0.115], c);
      if (i % 2) sphere(m, gx, sy + 0.05 + gh + 0.07, f + 0.12, 0.08, col('#fff4e4'), 1, 1, 0.4, 4);
    }
  }
  // a painted sheen across the glass (two pale diagonal bands)
  for (const [o, w2] of [[0.12, 0.16], [0.42, 0.07]] as [number, number][]) {
    const a = wx0 + winW * o;
    quad(m, [a, wy0 + 0.1, f + 0.13], [a + w2, wy0 + 0.1, f + 0.13], [a + w2 + 0.55, wy1 - 0.45, f + 0.13], [a + 0.55, wy1 - 0.45, f + 0.13], col('#fff6dc'));
  }
  // glass mullion (a thin cream cross)
  quad(m, [(wx0 + wx1) / 2 - 0.02, wy0, f + 0.125], [(wx0 + wx1) / 2 + 0.02, wy0, f + 0.125], [(wx0 + wx1) / 2 + 0.02, wy1 - 0.5, f + 0.125], [(wx0 + wx1) / 2 - 0.02, wy1 - 0.5, f + 0.125], cream);
  // the door
  const dx0 = wx1 + 0.35;
  const dx1 = xr - 0.28;
  arch(dx0 - 0.08, dx1 + 0.08, 0.45, 2.55, f + 0.06, cream);
  arch(dx0, dx1, 0.45, 2.5, f + 0.09, wood);
  {
    const cx = (dx0 + dx1) / 2;
    const r = (dx1 - dx0) * 0.22;
    for (let i = 0; i < 10; i++) {
      const a0 = (i / 10) * Math.PI * 2;
      const a1 = ((i + 1) / 10) * Math.PI * 2;
      tri(m, [cx, 1.85, f + 0.115], [cx + Math.cos(a0) * r, 1.85 + Math.sin(a0) * r, f + 0.115], [cx + Math.cos(a1) * r, 1.85 + Math.sin(a1) * r, f + 0.115], gold);
    }
    quad(m, [cx - 0.16, 0.6, f + 0.115], [cx + 0.16, 0.6, f + 0.115], [cx + 0.16, 1.2, f + 0.115], [cx - 0.16, 1.2, f + 0.115], jit(wood, k, 0.1));
  }
  // a step
  quad(m, [dx0 - 0.15, 0, f + 0.5], [dx1 + 0.15, 0, f + 0.5], [dx1 + 0.15, 0.18, f + 0.5], [dx0 - 0.15, 0.18, f + 0.5], col('#efe0c6'));
  quad(m, [dx0 - 0.15, 0.18, f + 0.5], [dx1 + 0.15, 0.18, f + 0.5], [dx1 + 0.15, 0.18, f + 0.06], [dx0 - 0.15, 0.18, f + 0.06], col('#f6ead2'));
  // --- the awning: a sloped scalloped striped canopy with a row of little lights on its edge
  {
    const stripes = Math.round(W * 2.2);
    const yA = 3.05;
    const out = 1.15;
    for (let i = 0; i < stripes; i++) {
      const x0 = xl - 0.05 + ((W + 0.1) * i) / stripes;
      const x1 = xl - 0.05 + ((W + 0.1) * (i + 1)) / stripes;
      const c = i % 2 ? aw1 : aw2;
      quad(m, [x0, yA + 0.35, f + 0.05], [x1, yA + 0.35, f + 0.05], [x1, yA - 0.12, f + out], [x0, yA - 0.12, f + out], jit(c, i, 0.03));
      tri(m, [x0, yA - 0.12, f + out], [x1, yA - 0.12, f + out], [(x0 + x1) / 2, yA - 0.34, f + out + 0.02], c);
      // the little lights: a painted dab of warm gold under every other scallop
      if (i % 2 === 0) sphere(m, (x0 + x1) / 2, yA - 0.42, f + out + 0.04, 0.045, col('#fff0b8'), 1, 1, 1, 3);
    }
    // the awning's side triangles
    tri(m, [xl - 0.05, yA + 0.35, f + 0.05], [xl - 0.05, yA - 0.12, f + out], [xl - 0.05, yA - 0.12, f + 0.05], jit(aw2, 9, 0.03));
    tri(m, [xr + 0.05, yA + 0.35, f + 0.05], [xr + 0.05, yA - 0.12, f + 0.05], [xr + 0.05, yA - 0.12, f + out], jit(aw2, 8, 0.03));
  }
  // --- the sign: a round hanging sign (or a little striped balloon) on a curly bracket
  {
    const sx = xl + 0.1;
    rod(m, [sx, 3.55, f + 0.06], [sx, 3.55, f + 0.62], 0.025, col('#6b4a3a'));
    const sc = k % 2 ? col('#ffd6e0') : col('#cdeee2');
    for (let i = 0; i < 12; i++) {
      const a0 = (i / 12) * Math.PI * 2;
      const a1 = ((i + 1) / 12) * Math.PI * 2;
      const r = 0.3;
      tri(m, [sx, 3.2, f + 0.62], [sx + Math.cos(a0) * r, 3.2 + Math.sin(a0) * r, f + 0.62], [sx + Math.cos(a1) * r, 3.2 + Math.sin(a1) * r, f + 0.62], sc);
      tri(m, [sx, 3.2, f + 0.62], [sx + Math.cos(a1) * r * 0.55, 3.2 + Math.sin(a1) * r * 0.55, f + 0.63], [sx + Math.cos(a0) * r * 0.55, 3.2 + Math.sin(a0) * r * 0.55, f + 0.63], col('#fff4e4'));
    }
  }
  // --- the upper storeys: arched windows with shutters and a flower box (and a small balcony on some)
  const per = W > 4.8 ? 3 : W > 4 ? 2 : 2;
  for (let st = 0; st < spec.stories; st++) {
    const y0 = 3.85 + st * 1.7;
    for (let i = 0; i < per; i++) {
      const cx = xl + ((i + 0.5) / per) * W;
      const w2 = Math.min(0.62, (W / per) * 0.5);
      arch(cx - w2 - 0.08, cx + w2 + 0.08, y0 - 0.08, y0 + 1.3, f + 0.05, cream);
      arch(cx - w2, cx + w2, y0, y0 + 1.22, f + 0.08, (st + i + k) % 3 === 0 ? gold : col('#cfe6f6'));
      quad(m, [cx - 0.015, y0, f + 0.1], [cx + 0.015, y0, f + 0.1], [cx + 0.015, y0 + 1.1, f + 0.1], [cx - 0.015, y0 + 1.1, f + 0.1], cream);
      // shutters
      const sh = col(['#7fc9b4', '#f4a9b6', '#b49ce6', '#f4c75c'][(k + i + st) % 4]);
      quad(m, [cx - w2 - 0.34, y0, f + 0.07], [cx - w2 - 0.08, y0, f + 0.07], [cx - w2 - 0.08, y0 + 1.1, f + 0.07], [cx - w2 - 0.34, y0 + 1.1, f + 0.07], sh);
      quad(m, [cx + w2 + 0.08, y0, f + 0.07], [cx + w2 + 0.34, y0, f + 0.07], [cx + w2 + 0.34, y0 + 1.1, f + 0.07], [cx + w2 + 0.08, y0 + 1.1, f + 0.07], sh);
      // the flower box
      quad(m, [cx - w2 - 0.1, y0 - 0.32, f + 0.4], [cx + w2 + 0.1, y0 - 0.32, f + 0.4], [cx + w2 + 0.1, y0 - 0.06, f + 0.4], [cx - w2 - 0.1, y0 - 0.06, f + 0.4], wood);
      quad(m, [cx - w2 - 0.1, y0 - 0.06, f + 0.4], [cx + w2 + 0.1, y0 - 0.06, f + 0.4], [cx + w2 + 0.1, y0 - 0.06, f + 0.06], [cx - w2 - 0.1, y0 - 0.06, f + 0.06], col('#8fc477'));
      for (let q = 0; q < 4; q++) sphere(m, cx - w2 + ((q + 0.5) / 4) * w2 * 2, y0 + 0.02, f + 0.3, 0.075, col(['#f08aa4', '#fbe9b5', '#b49ce6', '#f4c75c'][(q + i + st) % 4]), 1, 1, 1, 3);
    }
    if (spec.balcony && st === 0) {
      quad(m, [xl + 0.3, 3.55, f + 0.9], [xr - 0.3, 3.55, f + 0.9], [xr - 0.3, 3.55, f + 0.1], [xl + 0.3, 3.55, f + 0.1], col('#d8c3a0'));
      quad(m, [xl + 0.3, 3.55, f + 0.9], [xr - 0.3, 3.55, f + 0.9], [xr - 0.3, 4.05, f + 0.9], [xl + 0.3, 4.05, f + 0.9], col('#ffd9c0'));
    }
  }
  // --- the side walls (seen at the ends of a row): a pair of arched windows per storey
  for (const sx of [xl, xr]) {
    for (let st = 0; st < spec.stories; st++) {
      for (const zc of [-0.7, 0.7]) {
        const y0 = 0.9 + st * 1.9 + (st === 0 ? 0.3 : 0);
        const o = sx < 0 ? -0.04 : 0.04;
        quad(m, [sx + o, y0, zc - 0.32], [sx + o, y0, zc + 0.32], [sx + o, y0 + 1.15, zc + 0.32], [sx + o, y0 + 1.15, zc - 0.32], cream);
        quad(m, [sx + o * 1.6, y0 + 0.07, zc - 0.25], [sx + o * 1.6, y0 + 0.07, zc + 0.25], [sx + o * 1.6, y0 + 1.08, zc + 0.25], [sx + o * 1.6, y0 + 1.08, zc - 0.25], (st + k) % 2 ? gold : col('#cfe6f6'));
      }
    }
  }
  // --- ivy and blossoms (the concept art's flower-covered fronts): painted leaf and blossom dabs along the edges, the awning and the windows
  {
    const leaf = [col('#7fb26a'), col('#8fc477'), col('#6aa05e')];
    const bloom = ['#f6a8c0', '#fff4f0', '#d9c6f2', '#ffd9a0', '#f6a8c0'].map(col);
    let n = 0;
    const dab = (x: number, y: number, z: number, r: number, c: THREE.Color, rot: number) => {
      const ca = Math.cos(rot) * r;
      const sa = Math.sin(rot) * r;
      quad(m, [x - ca, y - sa, z], [x + sa, y - ca, z], [x + ca, y + sa, z], [x - sa, y + ca, z], c);
    };
    const run = (x0: number, y0: number, x1: number, y1: number, cnt: number, z: number) => {
      for (let i = 0; i < cnt; i++) {
        const t = (i + 0.5) / cnt;
        const jx = Math.sin((i + k) * 12.9) * 0.1;
        const jy = Math.cos((i + k) * 7.7) * 0.06;
        const x = x0 + (x1 - x0) * t + jx;
        const y = y0 + (y1 - y0) * t + jy;
        dab(x, y, z, 0.13 + (i % 3) * 0.03, leaf[(i + n) % 3], i * 1.7);
        if (i % 2 === 0) dab(x + 0.07, y + 0.05, z + 0.02, 0.075, bloom[(i + k + n) % 5], i * 0.9);
      }
      n++;
    };
    run(xl + 0.08, 0.7, xl + 0.12, H - 0.7, Math.round(H * 1.5), f + 0.1);
    run(xr - 0.08, 0.7, xr - 0.12, H - 0.7, Math.round(H * 1.5), f + 0.1);
    run(xl, 3.3, xr, 3.3, Math.round(W * 3), f + 0.14);
    for (let st = 0; st < spec.stories; st++) run(xl + 0.3, 3.7 + st * 1.7, xr - 0.3, 3.7 + st * 1.7, Math.round(W * 2), f + 0.1);
  }
  // --- the roof
  const topY = H;
  if (spec.roof === 'dome') {
    // a balloon-dome: a striped squashed sphere on the cornice, a gold finial, a pennant
    const rx = W * 0.5 + 0.05;
    const rz = D * 0.5 + 0.1;
    const cy = topY + 0.05;
    const rc = spec.roofCol.map(col);
    const sg = 12;
    const rg = 6;
    for (let j = 0; j < rg; j++) {
      const v0 = (j / rg) * (Math.PI / 2);
      const v1 = ((j + 1) / rg) * (Math.PI / 2);
      for (let i = 0; i < sg; i++) {
        const u0 = (i / sg) * Math.PI * 2;
        const u1 = ((i + 1) / sg) * Math.PI * 2;
        const P = (u: number, v: number) => [Math.sin(u) * Math.cos(v) * rx, cy + Math.sin(v) * rx * 0.95, Math.cos(u) * Math.cos(v) * rz];
        quad(m, P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), jit(rc[i % rc.length], i + j * 7, 0.04));
      }
    }
    rod(m, [0, cy + rx * 0.95, 0], [0, cy + rx * 0.95 + 0.45, 0], 0.03, col('#e2b858'));
    sphere(m, 0, cy + rx * 0.95 + 0.5, 0, 0.07, col('#e2b858'), 1, 1, 1, 4);
    tri(m, [0, cy + rx * 0.95 + 0.45, 0], [0.4, cy + rx * 0.95 + 0.36, 0], [0, cy + rx * 0.95 + 0.28, 0], col(k % 2 ? '#f08aa4' : '#7fc9b4'));
  } else if (spec.roof === 'gable') {
    const rc = col(spec.roofCol[0]);
    const ridge = topY + W * 0.32;
    quad(m, [xl - 0.15, topY, f + 0.25], [xr + 0.15, topY, f + 0.25], [xr + 0.15, ridge, 0], [xl - 0.15, ridge, 0], jit(rc, 1, 0.05));
    quad(m, [xr + 0.15, topY, -f - 0.2], [xl - 0.15, topY, -f - 0.2], [xl - 0.15, ridge, 0], [xr + 0.15, ridge, 0], jit(rc, 2, 0.05));
    tri(m, [xl, topY, f], [xr, topY, f], [0, ridge - 0.05, f], jit(wall, 7, 0.05));
    // a small dormer
    quad(m, [-0.35, topY + 0.1, f + 0.12], [0.35, topY + 0.1, f + 0.12], [0.35, topY + 0.85, f + 0.12], [-0.35, topY + 0.85, f + 0.12], col('#cfe6f6'));
    tri(m, [-0.45, topY + 0.85, f + 0.12], [0.45, topY + 0.85, f + 0.12], [0, topY + 1.3, f + 0.12], cream);
    rod(m, [0, ridge, 0], [0, ridge + 0.5, 0], 0.025, col('#6b4a3a'));
    tri(m, [0, ridge + 0.5, 0], [0.38, ridge + 0.4, 0], [0, ridge + 0.3, 0], col(k % 2 ? '#7fc9b4' : '#f08aa4'));
  } else {
    // flat roof: a parapet with bunting and a small balloon sign
    quad(m, [xl, topY, f], [xr, topY, f], [xr, topY + 0.5, f], [xl, topY + 0.5, f], cream);
    const cs = ['#f08aa4', '#fbe9b5', '#7fc9b4', '#b49ce6', '#f4c75c'].map(col);
    for (let i = 0; i < 7; i++) {
      const x0 = xl + (i / 7) * W;
      const x1 = xl + ((i + 0.85) / 7) * W;
      tri(m, [x0, topY + 0.45, f + 0.06], [x1, topY + 0.45, f + 0.06], [(x0 + x1) / 2, topY + 0.05, f + 0.06], cs[i % 5]);
    }
    sphere(m, xr - 0.5, topY + 1.0, 0, 0.45, col('#f6c3cc'), 1, 1.15, 1, 8);
    rod(m, [xr - 0.5, topY + 0.55, 0], [xr - 0.5, topY, 0], 0.02, col('#8a6a4a'));
  }
  // --- a balloon bouquet tied to the awning corner (some modules)
  if (spec.bouquet) {
    const bx = xr - 0.15;
    const colors = ['#f08aa4', '#7fc9b4', '#f4c75c', '#b49ce6', '#6fb0e0'];
    const hs = [4.9, 5.3, 4.6, 5.1, 5.5];
    const dxs = [-0.3, 0.1, 0.35, -0.05, 0.2];
    for (let i = 0; i < 5; i++) {
      sphere(m, bx + dxs[i] * 0.6, hs[i] + 0.3, f + 0.7 + (i % 2) * 0.15, 0.3, col(colors[(i + k) % 5]), 1, 1.18, 1, 6);
      rod(m, [bx, 3.45, f + 0.7], [bx + dxs[i] * 0.6, hs[i] - 0.05, f + 0.7 + (i % 2) * 0.15], 0.006, col('#e8dccb'));
    }
  }
  // wind every face outward from the building's middle (double-sided material, ink hull needs it right)
  const cx0 = 0;
  const cy0 = H * 0.45;
  for (let i = 0; i < m.pos.length; i += 9) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = m.pos.slice(i, i + 9);
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (ax + bx + cx) / 3 - cx0, my = (ay + by + cy) / 3 - cy0, mz = (az + bz + cz) / 3;
    if (nx * mx + ny * my + nz * mz < 0) {
      for (let q = 0; q < 3; q++) {
        const t = m.pos[i + 3 + q];
        m.pos[i + 3 + q] = m.pos[i + 6 + q];
        m.pos[i + 6 + q] = t;
      }
      const o = (i / 9) * 6;
      for (let q = 0; q < 2; q++) {
        const t = m.uv[o + 2 + q];
        m.uv[o + 2 + q] = m.uv[o + 4 + q];
        m.uv[o + 4 + q] = t;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(m.col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
  g.computeVertexNormals();
  addSmoothNormals(g);
  return g;
}

export function buildFacades(): THREE.BufferGeometry[] {
  return FACADES.map((s, i) => build(s, i));
}
export type { Mesh };
