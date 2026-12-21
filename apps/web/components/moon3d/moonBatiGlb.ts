import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BATI_GLB, flapAngle, flapParams, moveAmount } from '@/lib/moon3d/batiGlb';

/**
 * The Moon Bati from the Tripo GLB (body + two wing nodes). Same surface as the old code-built one (lab/planetmini/moonBati.ts) where the plaza uses it:
 * root, tick(dt), state.presented, dispose. Wings: gentle flap about the hinge (z), calmer when idle, static in reduced motion; a soft squash like the planet Batis.
 * Colours are unlit (MeshBasicMaterial). The carry code stays unused (the Bluena follows as its own cloud).
 */
export type MoonBatiGlb = {
  root: THREE.Group;
  state: { presented: number; move: number; calm: boolean };
  tick: (dt: number) => void;
  /** meshes, triangles and wing node names (tests / budget) */
  stats: () => { meshes: number; tris: number; wings: string[] };
  dispose: () => void;
};

export async function createMoonBatiGlb(url: string = BATI_GLB): Promise<MoonBatiGlb> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const wingL = model.getObjectByName('wingL'), wingR = model.getObjectByName('wingR');
  if (!wingL || !wingR) throw new Error('bati-moon.glb has no wingL / wingR');
  const root = new THREE.Group();
  const sq = new THREE.Group(); // squash pivot at the feet
  sq.add(model); root.add(sq);
  const own: { dispose: () => void }[] = [];
  model.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    own.push(m.geometry);
    const old = m.material as THREE.MeshStandardMaterial;
    // UNLIT painted colour, both faces: the pastel texture shows exactly as painted from any side (the shaded side is never darker than the lit side),
    // and each wing has its own texture sampled from its front, so a wing looks the same from the front and from behind
    const mat = new THREE.MeshBasicMaterial({ map: old.map, side: THREE.DoubleSide, toneMapped: false });
    if (mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
    m.material = mat; own.push(mat); if (old.map) own.push(old.map);
  });
  const calmMq = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const state = { presented: 0, move: 0, calm: !!calmMq?.matches };
  let t = 0, phase = 0, mv = 0;
  // the wing plates face forward-back, so a butterfly flap is an open/close swing about the wing's root edge (y): a negative y-rotation on the left wing opens it
  const pose = () => {
    const { amp } = flapParams(mv, state.calm);
    const a = flapAngle(phase, amp);
    wingL.rotation.y = -a; wingR.rotation.y = a;
  };
  const tick = (dt: number) => {
    t += dt;
    const target = Math.max(moveAmount(state.move), state.presented);
    mv += (target - mv) * (1 - Math.exp(-5 * dt));
    const { hz } = flapParams(mv, state.calm);
    phase += hz * dt;
    if (!state.calm) { const k = Math.sin(t * 2.4); sq.scale.set(1 + 0.025 * k, 1 - 0.035 * k, 1 + 0.025 * k); } else sq.scale.set(1, 1, 1);
    pose();
  };
  pose();
  const stats = () => {
    let meshes = 0, tris = 0;
    model.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { meshes++; const g = m.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
    return { meshes, tris: Math.round(tris), wings: [wingL.name, wingR.name] };
  };
  return { root, state, tick, stats, dispose: () => { root.removeFromParent(); own.forEach((x) => x.dispose()); } };
}
