import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildBatiStandIn, buildPlayerStandIn } from './figures';

/**
 * The player's character. REAL = the same figure and the same clips the other plazas use: createPlanetMini(..., { embed: true, lite: true }) from
 * components/lab/planetmini/scene.ts (the Jupiter plaza hero is built exactly this way, see MeadowCanvas), driven by its own tick(dt) and its
 * 'walk' / 'idle' clips. Fallback (assets missing, ?avatar=standin, tests): a small low-poly chibi that just bobs.
 * Bati: the painted Bati model (bati-base.glb of the planet-mini set) when it loads, else the spiky stand-in.
 */
export type Clip = 'idle' | 'walk';
export type Avatar = { root: THREE.Group; real: boolean; setClip: (c: Clip) => void; tick: (dt: number) => void; dispose: () => void };

export async function createPlayerAvatar(member: string, standIn: boolean): Promise<Avatar> {
  const root = new THREE.Group();
  if (!standIn) {
    try {
      const { createPlanetMini } = await import('@/components/lab/planetmini/scene');
      const a = createPlanetMini(document.createElement('canvas'), { lite: true, member, planet: 'none', partner: false, clip: 'idle', view: 'behind', ink: false, nofan: true, speed: 1, embed: true });
      await a.ready;
      const r = a.root?.();
      if (r) {
        r.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(r);
        const h = Math.max(0.01, bb.max.y - bb.min.y);
        r.scale.setScalar(1 / h);
        r.position.y = -bb.min.y / h;
        r.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; }); // no ink hulls: flat look
        root.add(r);
        let clip: Clip = 'idle';
        return {
          root, real: true,
          setClip: (c) => { if (c !== clip) { clip = c; void a.set({ clip: c }); } },
          tick: (dt) => a.tick?.(dt),
          dispose: () => { root.removeFromParent(); a.dispose(); },
        };
      }
      a.dispose();
    } catch (e) { console.warn('moon3d: real avatar failed, using the stand-in', e); }
  }
  const m = buildPlayerStandIn();
  root.add(m);
  let walking = false, t = 0;
  return {
    root, real: false,
    setClip: (c) => { walking = c === 'walk'; },
    tick: (dt) => { t += dt; m.position.y = -0.06 + (walking ? Math.abs(Math.sin(t * 9)) * 0.04 : Math.sin(t * 2) * 0.01); m.rotation.z = walking ? Math.sin(t * 9) * 0.05 : 0; },
    dispose: () => { root.removeFromParent(); m.geometry.dispose(); },
  };
}

export async function createBati(standIn: boolean): Promise<{ root: THREE.Group; real: boolean }> {
  const root = new THREE.Group();
  if (!standIn) {
    try {
      const l = new GLTFLoader();
      l.setMeshoptDecoder(MeshoptDecoder);
      const g = await l.loadAsync('/lab/planet-mini/bati-base.glb');
      const o = g.scene;
      o.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(o);
      const h = Math.max(0.01, bb.max.y - bb.min.y);
      o.scale.setScalar(0.62 / h);
      o.position.y = (-bb.min.y * 0.62) / h;
      root.add(o);
      return { root, real: true };
    } catch (e) { console.warn('moon3d: Bati model failed, using the stand-in', e); }
  }
  root.add(buildBatiStandIn());
  return { root, real: false };
}
