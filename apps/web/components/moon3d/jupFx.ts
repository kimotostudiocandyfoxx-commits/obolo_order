import * as THREE from 'three';
import { createBrushFx } from '@/components/meadow/extras';
import { createPlazaFx, JUPITER_PAL } from '@/components/meadow/plazaFx';
import { U } from '@/lib/moon3d/feel';
import { createStrokeFx, type StrokeFx } from './strokeFx';

/**
 * THE MOON'S BRUSH EFFECTS ARE JUPITER'S (owner 12/21: the Moon's own dust and rise-in brushes still looked "meh"; the ones on Jupiter's plaza are good): this builds Jupiter's own
 * createBrushFx (components/meadow/extras.ts: the 128 px dry-brush dab texture, the one instanced draw of 200 dabs, the bend patch) and createPlazaFx (components/meadow/plazaFx.ts:
 * playAppear = strokes sweeping UP from below the spot into the figure's height, in Jupiter's pastel palette, then a small settle ring) and drives them with Jupiter's own timing:
 *   a friend rises in      playAppear at its feet, queued one per 90 ms, at most 6 waiting (the rise itself is appearScale, 1 / 2.2 s, as on Jupiter)
 *   the hero walks / runs  the plaza's trail: one camera-facing pink-white dab ('#fde3ee') every 0.04 s that sinks a little and fades in 0.45 s (the Bati's trail on Jupiter, here under the boots);
 *                          walking drops them sparser and smaller in count (one per 0.11 s), running at Jupiter's 0.04 s
 * Everything lives in ONE group scaled to the Moon's figures (Jupiter's effects are sized for a 2.9 unit hero / 2.375 unit friend; the Moon's are bigger, K): the effect code is unchanged and the
 * whole look scales with the figure. Positions are given in Jupiter units like the world's own (x, y above the ground, z); no glow, no bloom, no new textures; light mode: no trail, a
 * smaller appear.
 */
/** the Moon figure over Jupiter's: the whole effect is drawn K times as big (the hero is 3.5 units tall against 2.9; the friends are 1.5x the Jupiter friend) */
export const FX_K = 1.4;
/** Jupiter's own trail interval (extras.ts update); the walking hero drops sparser */
/** the Moon's friends are bigger than Jupiter's (owner 12/21): the rise-in strokes spread 1.6x wider and number 1.8x as many (light mode: 1.2x), still the one instanced draw (200 dabs, 2 triangles each) */
export const APPEAR_AREA = 1.6, APPEAR_COUNT = 1.8, APPEAR_COUNT_LIGHT = 1.2;
export const TRAIL_RUN_S = 0.04, TRAIL_WALK_S = 0.11;

export type MoonFx = {
  group: THREE.Group;
  /** a friend appears at its feet (Jupiter units: ground at y = 0; h its height); false when the effect is full / reduced (the caller still scales the figure) */
  appear: (x: number, y: number, z: number, h: number, palette?: string[], more?: { area?: number; count?: number }) => boolean;
  /** each frame: dt, the camera, and (while the hero moves) where to drop the trail (Jupiter units, behind the boots) with the drop interval; null = none */
  update: (dt: number, cam: THREE.Camera, trail: { x: number; y: number; z: number; every: number } | null) => void;
  live: () => number;
  /** the opaque stroke engine (null with style 'jupiter'): avatar-height units */
  raw: StrokeFx | null;
  dispose: () => void;
};

export function createMoonFx(o: { scene: THREE.Scene; cam: THREE.Camera; light: boolean; reduced?: boolean; style?: 'opaque' | 'jupiter' }): MoonFx {
  if (o.style === 'opaque') {
    // OPT-IN (?fx=opaque; the owner preferred the Jupiter-style look, so it is NOT the default): opaque hand-painted brush strokes, no alpha blending, no round shapes (components/moon3d/strokeFx.ts). Jupiter's createBrushFx below stays as it was (?fx=jupiter).
    const sfx = createStrokeFx({ scene: o.scene, light: o.light, reduced: o.reduced });
    let acc = 0;
    return {
      group: new THREE.Group(),
      appear: (x, y, z, h, palette, more) => sfx.appear(x * U, y * U, z * U, h * U, palette, more),
      update(dt, cam, trail) {
        sfx.update(dt, cam);
        acc += dt;
        if (trail && !o.reduced && !(o.light && trail.every > TRAIL_RUN_S * 1.5) && acc >= trail.every) { acc = 0; sfx.drop(trail.x * U, trail.y * U, trail.z * U, 1.9); }
      },
      live: () => sfx.live(),
      raw: sfx,
      dispose: () => sfx.dispose(),
    };
  }
  const group = new THREE.Group();
  group.scale.setScalar(U * FX_K);
  o.scene.add(group);
  const disposables: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };
  // Jupiter's brush fx adds its one mesh to the "scene" it is given: the scaled group is that scene
  const fx = createBrushFx(group as unknown as THREE.Scene, keep);
  const plaza = createPlazaFx(fx, o.cam, 'jupiter', { reduced: !!o.reduced });
  const k = 1 / FX_K;
  return {
    group,
    appear: (x, y, z, h, palette, more) => plaza.playAppear({ x: x * k, y: y * k, z: z * k }, h * k, palette ?? (o.light ? JUPITER_PAL.slice(0, 3) : JUPITER_PAL), more ?? (o.light ? { area: APPEAR_AREA, count: APPEAR_COUNT_LIGHT } : { area: APPEAR_AREA, count: APPEAR_COUNT })),
    update(dt, cam, trail) {
      // reduced: nothing; light mode: the trail only while running
      if (o.reduced || (o.light && trail && trail.every > TRAIL_RUN_S * 1.5)) trail = null;
      fx.update(dt, cam, trail ? { x: trail.x * k, y: trail.y * k, z: trail.z * k } : null, trail?.every);
    },
    live: () => fx.live(),
    raw: null,
    dispose() { group.removeFromParent(); for (const d of disposables) d.dispose(); },
  };
}
