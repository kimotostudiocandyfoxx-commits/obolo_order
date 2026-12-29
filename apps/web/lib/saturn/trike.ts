// SATURN trike assembly: the Tripo pink jelly BODY (public/saturn/trike-body.glb, 1 mesh / 1 material) + the procedural parts (trikeParts.ts) placed at the anchors of trike-body.anchors.json.
// Frame: the assembled `root` stands on the ground (y = 0), faces +z, 1.0 unit = the body length = ONE rider figure height (RIDER.md: the rider is 1.0 tall). The body GLB itself has its base on y = 0 and is lifted by `-anchors.groundY` inside the root.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { propMaterial } from './propMaterial';
import { accessories, recordFaceTexture, recordWheel } from './trikeParts';

export const SATURN_BASE = '/saturn';
type V3 = [number, number, number];
export type TrikeAnchors = {
  version: 1; unit: string; front: '+z'; groundY: number; size: V3;
  wheels: { id: 'front' | 'rearL' | 'rearR'; pos: V3; radius: number; width: number }[];
  seat: { pos: V3 }; handlebar: { pos: V3; span: number; gripL: V3; gripR: V3 }; horn: { pos: V3; mouthRadius: number; neck: number }; headlamp: { pos: V3; radius: number };
  footrest: { L: V3; R: V3 }; budget: { tris: number; draws: number };
};
export type Trike = {
  root: THREE.Group; /** the body lifted to its ride height (its pivot is the body GLB's: base centre) */ bodyGroup: THREE.Group; body: THREE.Mesh; anchors: TrikeAnchors;
  wheels: THREE.Group[]; /** handlebar + horn + headlamp, one merged mesh */ parts: THREE.Mesh;
  /** spin the wheels as if the trike rolls at `speed` (units / s) */ update(dt: number, speed?: number): void; drawCalls(): number; dispose(): void;
};
let proto: Promise<{ gltf: Awaited<ReturnType<GLTFLoader['loadAsync']>>; anchors: TrikeAnchors }> | null = null;
const load = (base: string) => (proto ??= (async () => { const [gltf, anchors] = await Promise.all([new GLTFLoader().loadAsync(`${base}/trike-body.glb`), fetch(`${base}/trike-body.anchors.json`).then((r) => r.json() as Promise<TrikeAnchors>)]); return { gltf, anchors }; })());

export async function loadTrike(base: string = SATURN_BASE, o: { parts?: boolean } = {}): Promise<Trike> {
  const { gltf, anchors: A } = await load(base);
  const root = new THREE.Group(); root.name = 'trike'; const bodyGroup = new THREE.Group(); bodyGroup.name = 'trikeBody'; bodyGroup.position.y = -A.groundY; root.add(bodyGroup);
  const src = gltf.scene.clone(true); let body!: THREE.Mesh; src.traverse((x) => { if ((x as THREE.Mesh).isMesh && !body) body = x as THREE.Mesh; }); bodyGroup.add(src);
  body.material = propMaterial(body.material as THREE.Material); // Lambert on the baked jelly texture (display-referred, see propMaterial.ts)
  const face = recordFaceTexture(); const wheels: THREE.Group[] = []; const P = (v: V3) => new THREE.Vector3(...v);
  const parts = accessories({ bar: A.handlebar.pos, span: A.handlebar.span, horn: A.horn.pos, mouthR: A.horn.mouthRadius, neck: A.horn.neck, lamp: A.headlamp.pos, lampR: A.headlamp.radius });
  if (o.parts !== false) {
    for (const w of A.wheels) { const g = recordWheel(w.radius, w.width, face); g.name = 'wheel-' + w.id; g.position.copy(P(w.pos)); bodyGroup.add(g); wheels.push(g); }
    bodyGroup.add(parts);
  }
  let roll = 0;
  return {
    root, bodyGroup, body, anchors: A, wheels, parts,
    update(dt, speed = 0) { roll += (speed * dt); wheels.forEach((w, i) => { (w.userData.spin as THREE.Object3D).rotation.x = roll / w.userData.radius; void i; }); },
    drawCalls() { let n = 0; root.traverse((x) => { if ((x as THREE.Mesh).isMesh) n++; }); return n; },
    dispose() { face.dispose(); root.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh && m !== body) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); },
  };
}
