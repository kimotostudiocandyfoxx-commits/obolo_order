import type { HomePlanet } from '@obolo/shared';
import type { HomeObjectKind, ObjectBox } from '@/lib/planetTemplate/homeObjects';
import BOXES from '../../public/ac/objects/boxes.json';
import type { AcThing } from './layout';

/**
 * Client 2026-12-11 (AC homes): the planet's three things repainted in the AC style (design/style-ac/objects, cut-outs in
 * public/ac/objects/<planet>-<kind>.webp; boxes.json: each one's width / height) and where they are on a W×H home.
 */
/** bumped when the pictures change in place (a phone keeps an old copy of the same name otherwise) */
const AC_THING_V = '20261212rs';
export const acThingArt = (planet: HomePlanet, kind: HomeObjectKind) => `/ac/objects/${planet}-${kind}.webp?v=${AC_THING_V}`;
export const acThingAspect = (planet: HomePlanet, kind: HomeObjectKind) => {
  const b = (BOXES as Record<string, { w: number; h: number } | undefined>)[`${planet}-${kind}`];
  return b ? b.w / b.h : 1;
};

/** a thing's box on the home (px) in the shape HomeObjects takes, with its layer */
export function thingBox(planet: HomePlanet, t: AcThing, W: number, H: number): ObjectBox & { z: number; aura?: boolean; ground?: boolean; quiet?: boolean } {
  const h = t.h * H;
  // a wide thing (the sofa, the plane) is held to about the area of an upright one
  const a = t.aura ? 1 : acThingAspect(planet, t.kind);
  const hh = a > 1.25 ? h / Math.sqrt(a / 1.25) : h;
  const w = hh * a;
  const cx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, t.cx * W));
  const top = t.cy * H - hh / 2;
  return { l: cx - w / 2, r: cx + w / 2, t: top, b: top + hh, w, h: hh, cx, feet: top + hh, flip: false, pad: false, z: t.z, aura: t.aura, ground: t.ground, quiet: t.quiet };
}
