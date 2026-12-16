import * as THREE from 'three';

/** The five ear types as separate small meshes (model units: the figure is 1 high). Built at the origin, base on y=0, pointing +y. */
export type EarKind = 'fox' | 'cat' | 'rabbit' | 'bear' | 'hamster';
export const EAR_KINDS: EarKind[] = ['fox', 'cat', 'rabbit', 'bear', 'hamster'];
export const EAR_LABEL: Record<EarKind, string> = { fox: 'きつね', cat: 'ねこ', rabbit: 'うさぎ', bear: 'くま', hamster: 'ハムスター' };

type Spec = { h: number; w: number; d: number; round: boolean; tilt: number; inner: number; spread: number; sink: number };
const SPEC: Record<EarKind, Spec> = {
  fox: { h: 0.105, w: 0.062, d: 0.022, round: false, tilt: 0.22, inner: 0.62, spread: 0.048, sink: 0.012 },
  cat: { h: 0.07, w: 0.062, d: 0.02, round: false, tilt: 0.3, inner: 0.6, spread: 0.056, sink: 0.01 },
  rabbit: { h: 0.19, w: 0.05, d: 0.02, round: true, tilt: 0.16, inner: 0.6, spread: 0.034, sink: 0.014 },
  bear: { h: 0.044, w: 0.05, d: 0.03, round: true, tilt: 0.55, inner: 0.52, spread: 0.07, sink: 0.014 },
  hamster: { h: 0.022, w: 0.036, d: 0.02, round: true, tilt: 0.7, inner: 0.5, spread: 0.076, sink: 0.008 },
};
export const earSpec = (k: EarKind) => SPEC[k];

function outline(s: Spec, k: number): THREE.Shape {
  const sh = new THREE.Shape();
  const w = (s.w / 2) * k, h = s.h * k;
  if (s.round) {
    // rounded: a squashed capsule
    sh.moveTo(-w, 0);
    sh.bezierCurveTo(-w * 1.1, h * 0.55, -w * 0.7, h, 0, h);
    sh.bezierCurveTo(w * 0.7, h, w * 1.1, h * 0.55, w, 0);
    sh.lineTo(-w, 0);
  } else {
    // pointed, a little curved on the outer edge
    sh.moveTo(-w, 0);
    sh.quadraticCurveTo(-w * 0.95, h * 0.55, -w * 0.18, h);
    sh.quadraticCurveTo(w * 0.7, h * 0.6, w, 0);
    sh.lineTo(-w, 0);
  }
  return sh;
}

/** one ear: outer fur + a lighter inner face on the front, as one group; colours are set by the caller's materials */
export function buildEar(kind: EarKind, outer: THREE.Material, inner: THREE.Material): THREE.Group {
  const s = SPEC[kind];
  const g = new THREE.Group();
  const geo = new THREE.ExtrudeGeometry(outline(s, 1), { depth: s.d, bevelEnabled: true, bevelSize: s.d * 0.3, bevelThickness: s.d * 0.35, bevelSegments: 2, curveSegments: 10 });
  // taper the depth toward the tip (thick at the root, thin at the top), so the side view is an ear and not a bar
  const pos = geo.attributes.position;
  for (let n = 0; n < pos.count; n++) {
    const t = Math.min(1, Math.max(0, pos.getY(n) / s.h));
    pos.setZ(n, s.d / 2 + (pos.getZ(n) - s.d / 2) * (1 - (s.round ? 0.45 : 0.8) * t));
  }
  geo.computeVertexNormals();
  const o = new THREE.Mesh(geo, outer);
  o.position.z = -s.d / 2;
  const i = new THREE.Mesh(new THREE.ShapeGeometry(outline(s, s.inner), 10), inner);
  i.position.set(0, s.h * 0.1, s.d / 2 + s.d * 0.35 + 0.0008);
  g.add(o, i);
  return g;
}
