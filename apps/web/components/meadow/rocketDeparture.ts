import { ROCKET_SPEED } from '@/lib/moon3d/rocketSpeed';
import * as THREE from 'three';
import { loadRocketGlb, buildRocket, type RocketBuild } from '@/components/moon3d/rocketModel';
import { createRocketFx, type RocketFx } from '@/components/moon3d/rocketFx';
import { createRocketPlay } from '@/components/moon3d/rocketPlay';
import { createAnimalFig, type AnimalFig } from '@/components/moon3d/animalHero';
import { getBrushCover } from '@/components/moon3d/brushCover';
import { DEFAULT_PALETTE } from '@/lib/moon3d/brushCover';
import { PLANETS } from '@/lib/planet/planets';
import { createBrushFx } from './extras';
import { JUPITER_PAL } from './plazaFx';
import { LANDING_AT, LANDING_FIG_H, LANDING_WALK, LANDING_YAW, bigVanish, brushBasis, clipAtGround, type LandingSpec } from './rocketLanding';
import { enterGeo, doorDir, type RocketPlace } from '@/lib/moon3d/rocket';
import { APPEAR, VANISH, appearBelow, vanishPose } from '@/lib/moon3d/landing';
import { departSite, DEPART_WALK } from '@/lib/moon3d/departure';
import type { Destination } from '@/lib/moon3d/destinations';

/**
 * THE DEPARTURE from a planet with a sky (owner 2026-12-29; MOON-ARRIVAL.md section 10): the member tapped a planet in the sky and chose a destination; the rocket APPEARS out of the floor at their spot with the plaza's
 * APPEAR brush strokes (big, the same family as the landing's vanish), their animal walks to the back door, boards, the door shuts and the Moon's own launch flies it (brush cover) to the destination, where
 * `navigate` hands over (the destination's own arrival plays: the Moon's rocket lands, the Earth's hall lands it). Generic over the planet scene: the host passes the ground rules (`clamp`), the hero's spot and the
 * hand-over; the rocket, door machine, launch and cover are the Moon's (createRocketPlay with a context that has no Moon round it, as the landing).
 */
export type DepartureOpts = {
  scene: THREE.Scene; keep: <T extends { dispose(): void }>(x: T) => T; cam: THREE.Camera;
  spec: LandingSpec | null; reduced: boolean; dest: Destination;
  /** where the member stands now (scene units) */ hero: { x: number; z: number };
  /** keeps the rocket's site on solid ground (a planet's island rim): returns the nearest allowed point to (x, z) */ clamp?: (x: number, z: number) => { x: number; z: number };
  /** the controlled hero's place follows the walker (the planet's camera follows it) */ place: (x: number, z: number) => void;
  /** the launch's seam: go to the destination (true = handed over, the page leaves under the cover) */ navigate: (dest: Destination, palette: string[]) => boolean;
  /** the planet's own brush palette for the strokes */ palette?: string[]; /** colours of the full-screen brush cover instead of the destination's own (Venus: its pastels; the Moon's browns look muddy over them) */ cover?: string[];
};
export type Departure = {
  frame: (dt: number, camPos: THREE.Vector3) => void;
  camera: (pos: THREE.Vector3, look: THREE.Vector3) => void;
  busy: () => boolean; heroHidden: () => boolean;
  state: () => { phase: 'appear' | 'board' | 'launch' | 'back' | 'done'; t: number; stage: string | null; fig: { shown: boolean; clip: string; x: number; z: number } | null; site: RocketPlace; rocketScale: number; ready: boolean; handed: boolean };
  dispose: () => void;
};

export function createDeparture(o: DepartureOpts): Departure {
  const { scene } = o;
  const pal = o.palette ?? JUPITER_PAL;
  const site0 = departSite(o.hero, LANDING_AT, LANDING_YAW, DEPART_WALK);
  const sp = o.clamp ? o.clamp(site0.x, site0.z) : site0;
  const at: RocketPlace = { x: sp.x, z: sp.z, h: LANDING_AT.h };
  const g0 = enterGeo(at, LANDING_YAW, 0.3, []);
  const pos = { x: o.hero.x, z: o.hero.z }, dir = { x: 0, z: 0 };
  let yaw = Math.atan2(g0.stand.x - pos.x, g0.stand.z - pos.z), speed = 0;
  let rocket: RocketBuild | null = null, play: ReturnType<typeof createRocketPlay> | null = null, gone = false, ready = false, phase: 'appear' | 'board' | 'launch' | 'back' | 'done' = 'appear', t = 0, clock = 0, handed = false, vanishT = -1, vanishN = 0, appearN = 0, boarded = false;
  const bfx = createBrushFx(scene, o.keep, 1, 420);
  const fx: RocketFx = createRocketFx(scene, (m) => m);
  const fig: AnimalFig | null = o.spec ? createAnimalFig(o.spec) : null;
  let figOk = false; if (fig) { fig.root.visible = false; scene.add(fig.root); void fig.ready.then((ok) => { figOk = ok; }); }
  const wipePal = (id: string): string[] => { if (o.cover && o.cover.length >= 5) return [...o.cover]; const p = (PLANETS as unknown as Record<string, { paint: { wipe: readonly string[] } }>)[id]; return p ? [...p.paint.wipe] : DEFAULT_PALETTE; };
  void loadRocketGlb().then((data) => {
    if (gone || !data) return;
    rocket = buildRocket(data, at, (m) => m, { reduced: o.reduced });
    rocket.group.rotation.y = LANDING_YAW;
    clipAtGround(rocket.group); rocket.group.position.y = -at.h * 1.05; rocket.group.visible = false;
    scene.add(rocket.group);
    const solid = { x: at.x, z: at.z, yaw: 0, half: 0, r: 0 };
    play = createRocketPlay({
      rocket, at, solid, solids: () => [], U: 1, walkerR: 0.3, reduced: o.reduced, enterOn: false, launchOn: false,
      hero: () => ({ x: pos.x, z: pos.z }), setHero: (x, z) => { pos.x = x; pos.z = z; }, steer: (dx, dz) => { dir.x = dx; dir.z = dz; speed = LANDING_WALK; }, stop: () => { speed = 0; dir.x = dir.z = 0; },
      face: (x, z) => { yaw = Math.atan2(x - pos.x, z - pos.z); },
      bendY: () => 0,
      puff: (x, y, z, h, big) => { fx.burst(x, y, z, h * 0.55, big); }, trail: (x, y, z, size) => { fx.trail(x, y, z, size); },
      planet: (id) => { const p = wipePal(id); getBrushCover({ reduced: o.reduced })?.setPalette(p); return null as never; },
      grow: () => {}, cover: (k) => { const b = k > 0 ? getBrushCover({ reduced: o.reduced }) : null; b?.set(k); }, plazaOk: () => true,
      onLaunchComplete: (id, palette) => { handed = o.navigate(o.dest, palette.length >= 5 ? palette : wipePal(id)); return handed; },
    });
    ready = true; t = 0;
    if (o.reduced) { rocket.group.visible = true; rocket.group.position.y = 0; phase = 'board'; play.board(o.dest.id); }
  });
  const reveal = (below: number) => { if (!rocket) return; rocket.group.visible = true; rocket.group.position.y = -below * at.h; }; // full size, rising out of the floor (clipped by the ground)
  const frame = (dt: number, camPos: THREE.Vector3) => {
    if (gone) return;
    fx.update(dt, o.cam); bfx.update(dt, o.cam, null);
    if (!ready || !rocket || !play) return;
    clock += dt; t += dt * ROCKET_SPEED;
    if (phase === 'appear') {
      const b = brushBasis(o.cam);
      while (appearN < APPEAR.strokeAt.length && t >= APPEAR.strokeAt[appearN] && !o.reduced) { appearN++; bfx.appear(at.x, 0, at.z, at.h * 0.3, pal, b, { area: APPEAR.area, count: APPEAR.count }); if (appearN === 1) fx.burst(at.x, 0.4, at.z, at.h * 0.25, false); } // strokes come OUT OF THE GROUND round the footprint
      reveal(appearBelow(t)); rocket.update(clock);
      if (t >= APPEAR.DUR) { reveal(0); phase = 'board'; play.board(o.dest.id); }
    } else {
      if (speed > 0) { pos.x += dir.x * speed * dt; pos.z += dir.z * speed * dt; yaw = Math.atan2(dir.x, dir.z); }
      play.frame(dt, { x: camPos.x, y: camPos.y, z: camPos.z });
      rocket.update(clock);
      if (play.launching()) phase = 'launch';
      if (phase === 'launch' && !play.launching() && !handed) { phase = 'back'; vanishT = 0; } // the launch came back (nothing to go to): the rocket sinks away again, the rider returns
      if (phase === 'back' && vanishT >= 0) {
        vanishT += dt * ROCKET_SPEED;
        const p = vanishPose(vanishT);
        if (vanishN < VANISH.strokeAt.length && vanishT >= VANISH.strokeAt[vanishN] && !o.reduced) bigVanish(bfx, at, vanishN++, brushBasis(o.cam));
        rocket.group.position.y = -p.sink * at.h;
        if (p.k >= 1) { rocket.group.visible = false; phase = 'done'; }
      }
    }
    // the animal: walks to the door and in (visible until the door has shut behind it), placed like the arrival's
    if (fig) {
      const show = (phase === 'appear' ? t > 0.5 : phase === 'board') && play.hide() < 0.5 && figOk;
      fig.root.visible = show;
      if (show) { const sc = LANDING_FIG_H * play.heroScale(); fig.root.position.set(pos.x, play.lift(), pos.z); fig.root.rotation.y = yaw; fig.root.scale.setScalar(Math.max(0.001, sc)); fig.drive(dt, speed, yaw, sc); }
    }
    o.place(pos.x, pos.z);
    boarded ||= phase !== 'appear';
  };
  return {
    frame,
    camera: (pos, look) => { if (play && play.launching()) play.camera(pos, look); }, // only the launch's follow: the planet's own camera follows the walker to the door (the Moon's close door arc is sized for a small rocket)
    busy: () => phase !== 'done',
    heroHidden: () => phase !== 'done',
    state: () => ({ phase, t, stage: play?.stage() ?? null, fig: fig ? { shown: fig.root.visible, clip: fig.info().clip, x: fig.root.position.x, z: fig.root.position.z } : null, site: at, rocketScale: rocket ? 1 - Math.max(0, -rocket.group.position.y / at.h) / 1.05 : 0, /* 0 = under the floor, 1 = up */ ready, handed }),
    dispose: () => { gone = true; fig?.dispose(); fx.dispose(); if (rocket) { scene.remove(rocket.group); rocket.dispose(); } play?.dispose(); void boarded; void doorDir; },
  };
}
