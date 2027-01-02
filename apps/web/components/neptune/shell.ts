import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ease } from '@/lib/neptune/shellInput';

/**
 * The SEASHELL CONSOLE stand-in (¥0, procedural): two ridged half-shells (lathe) joined by a hinge at the back. Seen from straight above it is a clamshell that opens FLAT: the lid swings over the hinge and lies behind the base,
 * so the upper half of the picture is the SCREEN (inside of the lid) and the lower half the KEYS (inside of the base): pearl A / B buttons, a plus-shaped lavender D-pad and a diamond of four small pastel buttons (the chosen clam of the sheet neptK2). Screen corners and key centres are exposed in WORLD space
 * so the DOM game canvas and the touch areas can be laid over them by projection (any aspect, any turn). 3 draws. The real look comes from the concept sheets neptK1..K3.
 */
export const SHELL = { W: 3.2, D: 3.4, H: 0.7, screen: { w: 2.5, d: 2.5, z: 0.08 } } as const;
/** the CHOSEN look (owner 2027-01-02, sheet neptK2 top-right): a lavender-and-pearl ruffled clam, cream shell floor, lavender plus D-pad, a diamond of four small pastel buttons, two big pearls, a big pearl on top of the lid, brass hinge barrels, a pale aqua screen */
const K = { shell: '#cdbfe8', shell2: '#f1e8f8', rim: '#fbf5ea', floor: '#f6efe2', pearl: '#fdf7ee', dpad: '#b9a9e0', mint: '#a9dcc8', pink: '#f4b3c6', lilac: '#c4b3ea', cream: '#f8efd8', brass: '#c9a35a', screenFrame: '#efe6f7', screen: '#a9dcea' };
function halfShell(colA: string, colB: string): THREE.BufferGeometry {
  // lathe profile of a shallow cup (radius 1 at the rim), scaled to an ellipse; scallop ridges ripple the radius with the angle
  const pts: THREE.Vector2[] = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.cos(a) * 0.98 + 0.02 * (1 - i / 10), Math.sin(a))); }
  const g = new THREE.LatheGeometry(pts.reverse(), 36).toNonIndexed(); const pos = g.attributes.position, col = new Float32Array(pos.count * 3), c1 = new THREE.Color(colA), c2 = new THREE.Color(colB), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), phi = Math.atan2(z, x), rid = Math.cos(phi * 14); const rr = 1 + 0.035 * rid * Math.min(1, 1.3 - y * 1.0); pos.setXYZ(i, x * rr * (SHELL.W / 2), y * SHELL.H + 0.02 * rid, z * rr * (SHELL.D / 2)); c.copy(c1).lerp(c2, 0.5 + 0.5 * rid * 0.6 + y * 0.2); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function tint(g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
export type KeyPos = { id: 'left' | 'right' | 'up' | 'down' | 'a' | 'b' | 'pad0' | 'pad1' | 'pad2' | 'pad3' | 'pad4'; p: THREE.Vector3; r: number };
export type Shell = { /** how the console is seen: 'top' = straight down, flat open (the procedural one), 'front' = from the front and a little above (the Tripo model) */ view?: 'top' | 'front'; bounds?: THREE.Box3; root: THREE.Group; setOpen(t: number): void; screenCorners(): THREE.Vector3[]; keys(): KeyPos[]; tris(): number; dispose(): void };
export function createShell(): Shell {
  const root = new THREE.Group(); root.name = 'seashellConsole';
  // base: the lower shell with the key floor, pearls, plus D-pad, four pastel buttons (all static, in the base's local space; the base sits at the origin, the hinge at z = -D/2)
  const B: THREE.BufferGeometry[] = []; const base = halfShell(K.shell, K.shell2); base.scale(1, -1, 1); // cup opens upward? (the lathe dome points +y: flip so the cup holds the keys)
  const floor = new THREE.CylinderGeometry(1, 1, 0.04, 32).toNonIndexed(); floor.scale(SHELL.W / 2 * 0.9, 1, SHELL.D / 2 * 0.9); floor.translate(0, -0.05, 0); B.push(tint(floor, K.floor));
  const keyList: KeyPos[] = []; const addKey = (id: KeyPos['id'], x: number, z: number, r: number) => keyList.push({ id, p: new THREE.Vector3(x, 0, z), r });
  const cx = -0.88, cz = SHELL.D * 0.02; const arm = 0.32;
  // lavender plus-shaped D-pad: a flat cross (two rounded bars) with a hit circle at each arm
  for (const [w, d] of [[0.9, 0.3], [0.3, 0.9]] as const) { const bar = new THREE.BoxGeometry(w, 0.12, d).toNonIndexed(); bar.translate(cx, 0.03, cz); B.push(tint(bar, K.dpad)); }
  for (const [id, dx, dz] of [['left', -arm, 0], ['right', arm, 0], ['up', 0, -arm], ['down', 0, arm]] as const) addKey(id, cx + dx, cz + dz, 0.3);
  // a diamond of four small round pastel buttons in the middle (all act as A until the maker has more buttons)
  const mid = [[0, -0.3, K.mint], [0.3, 0, K.pink], [0, 0.3, K.lilac], [-0.3, 0, K.cream]] as const;
  mid.forEach(([dx, dz, c], i) => { const x = 0.0 + dx, z = cz + 0.15 + dz; const b = new THREE.CylinderGeometry(0.13, 0.13, 0.1, 14).toNonIndexed(); b.translate(x, 0.04, z); B.push(tint(b, c)); addKey(`pad${i}` as KeyPos['id'], x, z, 0.17); });
  for (const [id, x, z] of [['a', 1.08, cz - 0.3], ['b', 0.92, cz + 0.5]] as const) { const s = new THREE.SphereGeometry(0.27, 16, 12).toNonIndexed(); s.scale(1, 0.6, 1); s.translate(x, 0.04, z); B.push(tint(s, K.pearl)); addKey(id, x, z, 0.3); }
  const baseMesh = new THREE.Mesh(base, mat()); baseMesh.name = 'shellBase'; const keysMesh = new THREE.Mesh(mergeGeometries(B, false)!, mat()); keysMesh.name = 'shellKeys'; root.add(baseMesh, keysMesh);
  // lid: pivots about the hinge at the back edge of the base; closed it sits over the base, opened 180 degrees it lies flat behind it with its inside (the screen) facing up
  const pivot = new THREE.Group(); pivot.position.set(0, 0, -SHELL.D / 2); root.add(pivot);
  const lid = new THREE.Group(); lid.position.set(0, 0, SHELL.D / 2); pivot.add(lid);
  const L: THREE.BufferGeometry[] = []; const lidShell = halfShell(K.shell, K.shell2); L.push(lidShell);
  // lid local space: the dome is +y (closed it covers the base); its inside faces -y. The screen panel lies just under the rim plane, facing -y.
  const panel = new THREE.BoxGeometry(SHELL.screen.w, 0.03, SHELL.screen.d).toNonIndexed(); panel.translate(0, SHELL.screen.z, 0); L.push(tint(panel, K.screen));
  const frame = new THREE.BoxGeometry(SHELL.screen.w + 0.18, 0.02, SHELL.screen.d + 0.18).toNonIndexed(); frame.translate(0, SHELL.screen.z - 0.03, 0); L.push(tint(frame, K.screenFrame));
  const pearlTop = new THREE.SphereGeometry(0.3, 16, 12).toNonIndexed(); pearlTop.translate(0, SHELL.H + 0.04, 0); L.push(tint(pearlTop, K.pearl)); // the big pearl on top of the upper shell
  const lidMesh = new THREE.Mesh(mergeGeometries(L, false)!, mat()); lidMesh.name = 'shellLid'; lid.add(lidMesh);
  const hinge = new THREE.Mesh(tint(new THREE.CylinderGeometry(0.1, 0.1, SHELL.W * 0.4, 10).toNonIndexed().rotateZ(Math.PI / 2), K.brass), mat()); hinge.position.set(0, 0.05, -SHELL.D / 2); root.add(hinge);
  const p4 = [new THREE.Vector3(-SHELL.screen.w / 2, SHELL.screen.z - 0.02, -SHELL.screen.d / 2), new THREE.Vector3(SHELL.screen.w / 2, SHELL.screen.z - 0.02, -SHELL.screen.d / 2), new THREE.Vector3(SHELL.screen.w / 2, SHELL.screen.z - 0.02, SHELL.screen.d / 2), new THREE.Vector3(-SHELL.screen.w / 2, SHELL.screen.z - 0.02, SHELL.screen.d / 2)];
  const sh: Shell = {
    root,
    setOpen(t) { const e = ease(Math.max(0, Math.min(1, t))); pivot.rotation.x = -Math.PI * e; pivot.position.y = Math.sin(Math.PI * e) * 0.5; },
    screenCorners() { root.updateMatrixWorld(true); return p4.map((p) => lid.localToWorld(p.clone())); },
    keys() { root.updateMatrixWorld(true); return keyList.map((k) => ({ ...k, p: root.localToWorld(k.p.clone()) })); },
    tris() { let n = 0; root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { const g = m.geometry; n += (g.index ? g.index.count : g.attributes.position.count) / 3; } }); return Math.round(n); },
    dispose() { root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); },
  };
  sh.setOpen(0); return sh;
}
