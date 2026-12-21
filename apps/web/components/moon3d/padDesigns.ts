import * as THREE from 'three';
import { rng } from './paint';
import type { PadVariant } from '@/lib/moon3d/summon';
import { buildShell, buildGlbShell } from './shellPad';
import type { ShellData } from './shellGlb';

/**
 * The summon pad's design: the modelled cloud clam (pad 9, a Tripo GLB, shellGlb.ts) or, when it does not load, the procedural clam (pad 8, shellPad.ts). One merged mesh plus a list of vision marks for the shared
 * instanced brush-mark draw (SummonPad.tsx documents the instance layout). The earlier stone designs 1 to 6 and the shells 5 and 7 were removed (rejected). No glow.
 */
export type Design = {
  geo: THREE.BufferGeometry;
  /** where the feet stand (avatar heights above the pad's origin) */
  top: number;
  /** [aP x4 (x y z type), aQ x4 (w h rot group), aR x4 (seed speed p1 p2)] */
  inst: number[][];
  /** the holograms are mirrored under the surface (the pond) */
  reflect: boolean;
  /** has moon-phase discs (they read uSel) */
  dial: boolean;
  /** a lid that swings about a hinge (the shells): the stone shader reads aLid / uLidA */
  lid?: { hingeY: number; hingeZ: number; open: number; /** the GLB lid is modelled OPEN at this angle: the shader rotates by modelled - amount * open (the procedural lid is modelled shut) */ modelled?: number };
  /** the stone's own texture (the GLB's), else the shared painted stone */
  map?: THREE.Texture;
};

export function paintVerts(g: THREE.BufferGeometry, c: THREE.Color | ((x: number, y: number, z: number) => THREE.Color), jitter = 0, seed = 1) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3), r = rng(seed), p = g.attributes.position;
  for (let i = 0; i < n; i++) {
    const col = typeof c === 'function' ? c(p.getX(i), p.getY(i), p.getZ(i)) : c;
    const j = (1 + (r() - 0.5) * jitter) * 0.8; // the plaza's flat light is bright: 0.8 keeps the cream from washing out against the pale quilt
    a[i * 3] = col.r * j; a[i * 3 + 1] = col.g * j; a[i * 3 + 2] = col.b * j;
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
export function buildDesign(v: PadVariant, R: number, light: boolean, shell?: ShellData | null): Design {
  // the modelled clam (9), or the procedural one (8) when the GLB did not load
  return v === 9 && shell ? buildGlbShell(shell, R, light) : buildShell(8, R, light);
}
