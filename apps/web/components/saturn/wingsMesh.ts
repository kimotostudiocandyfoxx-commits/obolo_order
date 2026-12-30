// The winged Bati's wings (SATURN-EXPLORE-DESIGN 2, look after the concept image EX2 and the Jupiter Bati wings): two mirrored soft-pink FEATHERED wings, layered feathers painted on one canvas (pale pink body, cream inner, a soft rose RIM, NO black outline, no glow),
// procedural, ONE shared material and geometry (2 draws, < 400 triangles, cost 0). They grow from a small pink bud on the two sides of the jelly body just behind the handlebar column. The body of the trike stays wingless: the group is hidden at u = 0.
// Put `group` in the trike's `lean` group (trike units: 1.0 = body length). Pure maths of u / flap is lib/saturnplay/explore/wings.ts.
import * as THREE from 'three';
import { flapAngle, wingShape, type WingState } from '@/lib/saturnplay/explore/wings';

/** a feathered wing painted on a canvas: the span runs left -> right from the root, 5 layered feather fans (back = long and pale, front = short and rosy), each with a soft rose rim */
export function featherTexture(): THREE.CanvasTexture {
  const W = 512, H = 384, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.clearRect(0, 0, W, H);
  const root = { x: 26, y: H * 0.62 };
  const layers = [{ n: 7, len: 470, wid: 62, a0: -0.82, a1: 0.18, top: '#fff1f6', bot: '#f6b9d0' }, { n: 7, len: 380, wid: 58, a0: -0.7, a1: 0.28, top: '#ffe7f0', bot: '#f4a9c6' }, { n: 6, len: 292, wid: 54, a0: -0.55, a1: 0.38, top: '#ffe0ec', bot: '#f19fc0' }, { n: 5, len: 210, wid: 48, a0: -0.3, a1: 0.5, top: '#fff6e6', bot: '#f6c3d6' }, { n: 4, len: 132, wid: 40, a0: -0.05, a1: 0.7, top: '#fffaf0', bot: '#fbd6e2' }];
  const feather = (len: number, wid: number, top: string, bot: string) => {
    const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, bot); gr.addColorStop(0.55, top); gr.addColorStop(1, top);
    g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(len * 0.25, -wid * 0.62, len * 0.78, -wid * 0.55, len, 0); g.bezierCurveTo(len * 0.78, wid * 0.55, len * 0.25, wid * 0.62, 0, 0); g.closePath();
    g.fillStyle = gr; g.fill(); g.lineWidth = 5; g.strokeStyle = '#e9a7bf'; g.lineJoin = 'round'; g.stroke(); // the soft rose rim
    g.beginPath(); g.moveTo(len * 0.06, 0); g.lineTo(len * 0.9, 0); g.lineWidth = 2; g.strokeStyle = 'rgba(233,167,191,0.6)'; g.stroke(); // the quill
  };
  for (const L of layers) for (let i = 0; i < L.n; i++) { const a = L.a0 + (L.a1 - L.a0) * (i / (L.n - 1)); g.save(); g.translate(root.x, root.y); g.rotate(a); feather(L.len * (0.86 + 0.14 * Math.sin(i * 1.7 + L.n)), L.wid, L.top, L.bot); g.restore(); }
  // a soft cream shoulder at the root
  const rg = g.createRadialGradient(root.x + 10, root.y, 4, root.x + 10, root.y, 70); rg.addColorStop(0, 'rgba(255,246,236,0.95)'); rg.addColorStop(1, 'rgba(255,246,236,0)'); g.fillStyle = rg; g.beginPath(); g.arc(root.x + 10, root.y, 70, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export type WingsMesh = { group: THREE.Group; /** u 0..1 (WingState.u), the clock, how hard the rider steers / flies 0..1, reduced motion; returns the jelly body's extra side scale (the sprout bulge) */ update(w: WingState, time: number, drive: number, reduced: boolean): number; dispose(): void };
export function createWingsMesh(): WingsMesh {
  const group = new THREE.Group(); group.name = 'wings'; group.visible = false;
  const tex = featherTexture(); const span = 1.0, depth = span * (384 / 512) * 1.02;
  // the wing stands upright (like EX2, seen from behind it reads as a big feathered fan): span along +x from the root, the fan spreads up / down, leaning back a little and curling back toward the tip
  const geo = new THREE.PlaneGeometry(span, depth, 8, 4); geo.translate(span / 2 - 0.03, depth * 0.12, 0); geo.rotateX(-0.3); { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / span; p.setZ(i, p.getZ(i) - 0.16 * x * x); } }
  const mat = new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissiveMap: tex, emissive: new THREE.Color(0.3, 0.3, 0.3) });
  const budGeo = new THREE.SphereGeometry(0.075, 10, 8), budMat = new THREE.MeshLambertMaterial({ color: 0xf6b3c9 });
  const hinges: THREE.Group[] = [], wingMeshes: THREE.Mesh[] = [], buds: THREE.Mesh[] = [];
  for (const sd of [1, -1]) {
    const hinge = new THREE.Group(); hinge.position.set(sd * 0.25, 0.42, -0.06); const w = new THREE.Mesh(geo, mat); w.scale.x = sd; w.name = sd > 0 ? 'wingR' : 'wingL'; hinge.add(w);
    const bud = new THREE.Mesh(budGeo, budMat); bud.position.set(sd * -0.02, -0.02, 0); hinge.add(bud); group.add(hinge); hinges.push(hinge); wingMeshes.push(w); buds.push(bud);
  }
  return {
    group,
    update(w, time, drive, reduced) {
      const s = wingShape(w.u, reduced); group.visible = s.visible; if (!s.visible) return 0;
      const fl = flapAngle(time, w.u, drive, reduced);
      hinges.forEach((h, i) => { const sd = i === 0 ? 1 : -1; h.rotation.z = sd * (s.lift + fl); const o = Math.max(0.001, s.open); wingMeshes[i].scale.set(sd * o, 1, Math.pow(o, 0.7)); wingMeshes[i].visible = s.open > 0.02; buds[i].scale.setScalar(Math.max(0.001, s.bud)); });
      mat.opacity = s.alpha; mat.transparent = s.alpha < 0.999 || true; return s.bulge;
    },
    dispose() { geo.dispose(); mat.dispose(); tex.dispose(); budGeo.dispose(); budMat.dispose(); },
  };
}
