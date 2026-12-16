import { marsRiderPicture } from '../player/marsRoom';
import { figureFor, PLANET_HOMES, type FigureWings, type HomePlanet, type HomeRel, type HomeWork, type PlanetFigures, type PlanetHomeView } from '@obolo/shared';

/** one ダチ・推し on the home: their riding figure on this planet and the works they flew here (newest first) */
export interface HomePerson {
  id: string;
  name: string;
  rel: HomeRel;
  /** their figure on this planet (figureFor: Saturn the kororin ball, Jupiter the butterfly, Mercury the ship …) */
  figure: string | null;
  /** Jupiter: where their figure is cut into wings and body (measured when painted; none: the default cut) */
  wings?: FigureWings | null;
  /** no figure painted yet: the planet's sprite with their face on it */
  sprite: string;
  face: string | null;
  /** Saturn: the chibi that pops out of their kororin (author.figure, figureFor's chibi; else their older chibi picture) */
  chibi?: string | null;
  /** Mercury: their seated, vehicle-free mini for the jelly (author.mini.rider, the per-member mini job's no-vehicle variant); none: a sample rider */
  jellyRider?: string | null;
  works: HomeWork[];
}

/** a maker's riding figure on `planet`, as the feed carries it (author.figure / author.ball = figureFor on the server) */
export function figureOfAuthor(a: HomeWork['author'], planet: HomePlanet): string | null {
  return planet === 'saturn' ? (a.ball ?? a.figure ?? null) : (a.figure ?? null);
}

/** your own riding figure (GET /me planetFigures, figureFor) */
export function ownFigure(figures: PlanetFigures | null | undefined, planet: HomePlanet): string | null {
  const f = figureFor(figures, planet);
  return (planet === 'saturn' ? (f.ball ?? f.url) : f.url) ?? null;
}

/**
 * Your riding figure on a live home, with a stand-in while it is not painted yet (client 2026-11-29 — the members the
 * readiness counts without planet figures): the small chibi of your look (no background), else your look standing.
 * Saturn keeps its record (your kororin ball is the figure there) and Mercury its ship: no look in their place.
 */
export function ownFigureOrLook(me: { planetFigures?: PlanetFigures | null; lookChibi?: string | null; lookStandee?: string | null } | null | undefined, planet: HomePlanet): string | null {
  const f = ownFigure(me?.planetFigures, planet);
  if (f || planet === 'saturn' || planet === 'mercury') return f;
  return me?.lookChibi ?? me?.lookStandee ?? null;
}

/** the parts of a member's look a home draws for them (lookOfMe) */
export interface MeLook {
  planetFigures?: PlanetFigures | null;
  lookChibi?: string | null;
  lookStandee?: string | null;
  chibiPic?: string | null;
}

/**
 * Client 2026-12-04 (a tester saw demo people as themselves on days 5–7): a member's own pictures on a home — their figure
 * on this planet (ownFigureOrLook), the one dancing out on ▶ and the chibi out of their kororin — always from their own
 * look: their planet figures, else their look's chibi / standing picture. Never a sample person's: what they do not have
 * yet is simply not drawn (null). The old chibiPic (M-R262) is only a last resort; new members never get one.
 */
export function lookOfMe(me: MeLook | null | undefined, planet: HomePlanet): { figure: string | null; dance: string | null; chibi: string | null } {
  const saturnChibi = figureFor(me?.planetFigures, 'saturn').url ?? null;
  return {
    figure: ownFigureOrLook(me, planet),
    dance: me?.lookChibi ?? me?.chibiPic ?? saturnChibi ?? me?.lookStandee ?? null,
    chibi: saturnChibi ?? me?.lookChibi ?? me?.chibiPic ?? null,
  };
}

/**
 * Who comes out of your place when ▶ is pressed (Mercury: you dancing; Jupiter: your butterfly). Nobody coming out is to be
 * avoided: without the planet's first choice, the other one (your figure on this planet), else the template's own stand-in.
 */
export function dancerOf(danceAs: 'dance' | 'figure', me: { figure: string | null; dance?: string | null }, standIn: string | null): string | null {
  const first = danceAs === 'figure' ? me.figure : me.dance;
  const second = danceAs === 'figure' ? me.dance : me.figure;
  return first || second || standIn;
}

/** the people of a home: everyone with a work around you (dachi and 推し), the newest arrival first; one figure each */
export function peopleOf(view: PlanetHomeView | null | undefined): HomePerson[] {
  if (!view) return [];
  const planet = view.planet;
  const by = new Map<string, HomePerson>();
  const works = [...view.around].sort((a, b) => b.flownAt.localeCompare(a.flownAt));
  for (const w of works) {
    let p = by.get(w.author.id);
    if (!p) {
      p = { id: w.author.id, name: w.author.name, rel: w.rel, figure: planet === 'mars' ? marsRiderPicture(w.author.id, w) : figureOfAuthor(w.author, planet), wings: w.author.wings ?? null, chibi: planet === 'saturn' ? (w.author.figure ?? w.author.chibi ?? null) : null, jellyRider: planet === 'mercury' ? ((w.author.mini as { rider?: string | null } | null | undefined)?.rider ?? null) : null, sprite: PLANET_HOMES[planet].art.sprite, face: w.author.pic ?? null, works: [] };
      by.set(w.author.id, p);
    }
    p.works.push(w);
  }
  return [...by.values()];
}
