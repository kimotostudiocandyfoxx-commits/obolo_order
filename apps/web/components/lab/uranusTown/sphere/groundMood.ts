import * as THREE from 'three';
import { angleBetween, type V3 } from '@/lib/trip3d/world/sphere';
import type { TownWorld } from '@/lib/trip3d/world/sphereTown';

/**
 * The town's ground "mood" map: a small cube map painted on the CPU once (rgb = the colour, a = how much it replaces the paving):
 * grass round the planters and gardens (the plazas stay stone). The ground shader multiplies the
 * tiling paving by it, so a street is stone, a garden is grass, and nothing repeats in a way you can see.
 */
function hash3(x: number, y: number, z: number) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
function vnoise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), l(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v),
    l(l(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), l(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v),
    w,
  );
}
/** the direction a cube-map texel looks at (the GL face convention) */
function texelDir(face: number, sc: number, tc: number): V3 {
  let d: V3;
  switch (face) {
    case 0: d = [1, -tc, -sc]; break;
    case 1: d = [-1, -tc, sc]; break;
    case 2: d = [sc, 1, tc]; break;
    case 3: d = [sc, -1, -tc]; break;
    case 4: d = [sc, -tc, 1]; break;
    default: d = [-sc, -tc, -1];
  }
  const l = Math.hypot(...d);
  return [d[0] / l, d[1] / l, d[2] / l];
}

export function paintGroundMood(w: TownWorld, S = 96): THREE.CubeTexture {
  const R = w.R;
  const pts = w.streetPts;
  const half = w.streetHalf;
  const faces: THREE.DataTexture[] = [];
  const home: V3 = [0, 0, 1];
  const anti: V3 = [0, 0, -1];
  for (let f = 0; f < 6; f++) {
    const data = new Uint8Array(S * S * 4);
    for (let row = 0; row < S; row++)
      for (let col = 0; col < S; col++) {
        const q = texelDir(f, (2 * (col + 0.5)) / S - 1, (2 * (row + 0.5)) / S - 1);
        const nz = vnoise(q[0] * R * 0.22, q[1] * R * 0.22, q[2] * R * 0.22);
        const nz2 = vnoise(q[0] * R * 0.7 + 9, q[1] * R * 0.7, q[2] * R * 0.7);
        // distance to the nearest street centre line
        let best = 1e9;
        for (const p of pts) {
          const c = q[0] * p[0] + q[1] * p[1] + q[2] * p[2];
          if (c < 0.5) continue;
          const a = Math.acos(Math.min(1, c)) * R;
          if (a < best) best = a;
        }
        const dh = angleBetween(q, home) * R;
        const da = angleBetween(q, anti) * R;
        // meadow between the streets; the plazas stay stone
        let g = Math.min(1, Math.max(0, (best - (half + 2.3 + nz * 1.6)) / 1.6));
        g *= Math.min(1, Math.max(0, (dh - 21) / 3)) * Math.min(1, Math.max(0, (da - 15) / 3));
        const o = (row * S + col) * 4;
        data[o] = Math.round((0.46 + nz2 * 0.12) * 255);
        data[o + 1] = Math.round((0.62 + nz * 0.14) * 255);
        data[o + 2] = Math.round((0.34 + nz2 * 0.08) * 255);
        data[o + 3] = Math.round(Math.min(1, g * 0.95) * 255);
      }
    const dt = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    dt.colorSpace = THREE.SRGBColorSpace;
    faces.push(dt);
  }
  const tex = new THREE.CubeTexture(faces as unknown as HTMLImageElement[]);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}
