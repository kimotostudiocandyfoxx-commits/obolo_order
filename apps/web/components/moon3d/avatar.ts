import * as THREE from 'three';
import { buildPlayerStandIn } from './figures';
import { parseBatiSize } from '@/lib/moon3d/batiGlb';
import { attachGlasses, glassesFromQuery } from '@/lib/rider/glasses';
import { tintJelly, jellyTintOff } from '@/lib/rider/jellyTint';
import { reshapeJelly, armsOn } from '@/lib/rider/jellyArms';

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
  carries?: boolean; present?: (k: number) => void; sway?: (ax: number, az: number) => void;
  /** Moon form: the ground speed (avatar heights per second), drives how lively the wings flap */ move?: (speed: number) => void };
export type BatiForm = 'jupiter' | 'mercury' | 'moon';
/** the Moon plaza's Bati: the Moon form by default (owner 12/20), ?bati=jupiter for the old Jupiter form, ?bati=mercury */
export function batiFormFromQuery(): BatiForm {
  const v = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('bati') : null;
  return v === 'jupiter' || v === 'mercury' ? v : 'moon';
}
/** ?batisize= (see lib/moon3d/batiGlb.ts): the Moon Bati's size multiplier, default 0.33 */
export function batiSizeFromQuery(): number {
  return parseBatiSize(typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('batisize') : null);
}
export async function createBati(planet: BatiForm = 'jupiter', opts: { /** sunglasses on: default = the `?glasses=1` preview flag; the animal plaza asks for true (fitted at build time, exactly as the lab-approved preview) */ glasses?: boolean } = {}): Promise<BatiCompanion> {
  const wantGlasses = opts.glasses ?? glassesFromQuery();
  const root = new THREE.Group();
  if (planet === 'moon') {
    // the Moon form: the owner's original Bati with small butterfly wings (Tripo GLB public/lab/moon/bati-moon.glb, components/moon3d/moonBatiGlb.ts)
    try {
      const { createMoonBatiGlb } = await import('./moonBatiGlb');
      const g = await createMoonBatiGlb();
      g.tick(0);
      g.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(g.root);
      const k = BATI_H / Math.max(0.01, bb.max.y - bb.min.y);
      g.root.scale.setScalar(k); g.root.position.y = -bb.min.y * k;
      root.add(g.root);
      if (wantGlasses) attachGlasses(root, 'moon'); // owner preview: ?glasses=1 (lib/rider/glasses.ts)
      return { root, real: true, error: null, tick: (dt) => g.tick(dt), dispose: () => { root.removeFromParent(); g.dispose(); }, carries: false, present: (k) => { g.state.presented = k; }, move: (s) => { g.state.move = s; } };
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
    const jt = planet === 'mercury' && !jellyTintOff() ? tintJelly(root) : null; // + the lower body (tentacles) sways gently, a little more when the mount moves // softer jelly colour with an aqua cast (owner; ?jelly=old = the old colour)
    const arms = planet === 'mercury' && armsOn() ? reshapeJelly(root) : null; // OPT-IN (?arms=1): long arms instead of the tentacles (creepy: off by default)
    if (wantGlasses) attachGlasses(root, planet); // owner preview: ?glasses=1 (lib/rider/glasses.ts)
    return { root, real: true, error: null, tick: (dt) => { a.tick?.(dt); arms?.update(dt); jt?.update(dt); }, dispose: () => { root.removeFromParent(); a.dispose(); } };
  } catch (e) {
    console.warn('moon3d: the planet Bati could not be built', e);
    return { root, real: false, error: String((e as Error)?.message ?? e), tick: () => {}, dispose: () => root.removeFromParent() };
  }
}
/** Bati's height in the plaza (avatar heights): it is as big as it is next to the player on the planets */
export const BATI_H = 0.85;
