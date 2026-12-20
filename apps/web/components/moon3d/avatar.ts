import * as THREE from 'three';
import { buildPlayerStandIn } from './figures';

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

/**
 * Bati, the companion that travels with the player on every planet: the same Bati the Jupiter plaza hero rides (planet-mini scene, form 'jupiter' =
 * bati-jupiter-v5, the winged Bati; the "lite" one like the plaza), built by createPlanetMini with solo:true (Bati alone, the member hidden) and driven by
 * its own tick(dt) (wing strokes, bob). No stand-in: if it cannot be built, `root` stays empty and `error` says why.
 */
export type BatiCompanion = { root: THREE.Group; real: boolean; error: string | null; tick: (dt: number) => void; dispose: () => void;
  /** Moon form only: it carries the Bluena. present(k): 0..1 hold it up in front, bigger (the sofa presentation); sway(ax, az): the flight's acceleration in its own frame (the lantern's pendulum) */
  carries?: boolean; present?: (k: number) => void; sway?: (ax: number, az: number) => void };
export type BatiForm = 'jupiter' | 'mercury' | 'moon';
/** the Moon plaza's Bati: the Moon form by default (owner 12/20), ?bati=jupiter for the old Jupiter form, ?bati=mercury */
export function batiFormFromQuery(): BatiForm {
  const v = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('bati') : null;
  return v === 'jupiter' || v === 'mercury' ? v : 'moon';
}
export async function createBati(planet: BatiForm = 'jupiter'): Promise<BatiCompanion> {
  const root = new THREE.Group();
  if (planet === 'moon') {
    // the Moon form is built in code (planetmini/moonBati.ts): oval cream body, the regular Bati face, painted flapping wings
    try {
      const { createMoonBati, parseWing, parseCarry } = await import('@/components/lab/planetmini/moonBati');
      const qs = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
      const carry = parseCarry(qs.get('carry'));
      const m = createMoonBati({ wing: parseWing(qs.get('batiwing')), carry: 0 }); // sized without the carried box, then it picks it up
      m.tick(0);
      m.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(m.root);
      const k = BATI_H / Math.max(0.01, bb.max.y - bb.min.y);
      m.root.scale.setScalar(k); m.root.position.y = -bb.min.y * k;
      root.add(m.root);
      m.setCarry(qs.get('carry') === '0' ? 0 : carry);
      return { root, real: true, error: null, tick: (dt) => m.tick(dt), dispose: () => { root.removeFromParent(); m.dispose(); }, carries: qs.get('carry') !== '0', present: (k) => { m.state.presented = k; }, sway: (ax, az) => { m.state.swayX = ax; m.state.swayZ = az; } };
    } catch (e) {
      console.warn('moon3d: the Moon Bati could not be built', e);
      return { root, real: false, error: String((e as Error)?.message ?? e), tick: () => {}, dispose: () => root.removeFromParent() };
    }
  }
  try {
    const { createPlanetMini } = await import('@/components/lab/planetmini/scene');
    const a = createPlanetMini(document.createElement('canvas'), { lite: true, member: 'none', planet, partner: true, solo: true, clip: 'planet', view: 'behind', ink: false, nofan: true, speed: 1, embed: true });
    await a.ready;
    const r = a.root?.();
    if (!r) throw new Error('planet-mini built no root');
    r.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(r);
    const h = Math.max(0.01, bb.max.y - bb.min.y);
    const k = BATI_H / h;
    r.scale.setScalar(k);
    r.position.set(0, -bb.min.y * k, 0);
    r.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && (m.material as THREE.Material).side === THREE.BackSide) m.visible = false; });
    root.add(r);
    return { root, real: true, error: null, tick: (dt) => a.tick?.(dt), dispose: () => { root.removeFromParent(); a.dispose(); } };
  } catch (e) {
    console.warn('moon3d: the planet Bati could not be built', e);
    return { root, real: false, error: String((e as Error)?.message ?? e), tick: () => {}, dispose: () => root.removeFromParent() };
  }
}
/** Bati's height in the plaza (avatar heights): it is as big as it is next to the player on the planets */
export const BATI_H = 0.85;
