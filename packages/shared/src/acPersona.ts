import { z } from 'zod';
import { AC_PERSONA_TYPE_DATA } from './acPersonaTypesData';
/**
 * Client 2026-12-11/12 (AC art, step 3; decision A: the member's own look IS painted in the AC world): every member gets
 * ONE full-size AC persona, used everywhere (the Moon home's full-size slots, the palm items, the chat poses' base):
 * - the same person as their look (face, age, gender presentation, skin, hair), in one of the 8 approved persona types
 *   (types = data: acPersonaTypesData.ts, per planet), picked from their member colour until they choose;
 * - a heroic slightly-low camera, dignified (never under clothing);
 * - ONE palm up and EMPTY — the character's LEFT hand, the picture's right side (the planet's magic floats over it);
 * - NO hand-held props (client 2026-12-12: props make hands fail; signature items are worn, on the belt or on the back);
 * - a transparent background (painted on flat grey, cut out); plus the flying pose with the same rules.
 * The palm point is found on the cut-out itself (acPalmOf: the silhouette's right-most reach at chest height — the
 * outstretched hand), kept with the picture. Behind a switch (AC_PERSONA=on, or a tester's own 〔ACペルソナ〕 =
 * `sys.acPersona`), off by default until the client's OK. Kept in the member's onboarding JSON under `look.acPersona`.
 */

export const AC_PERSONA_KEY = 'look.acPersona';
/** a tester's own switch (〔ACペルソナ〕 on the tester bar), '1' = on */
export const AC_PERSONA_SWITCH_KEY = 'sys.acPersona';
/** the painter (identity + the AC look, the levelup test 2026-12-12) and the painted size */
export const AC_PERSONA_MODEL = 'openai:gpt-image@2.5-sunburst';
export const AC_PERSONA_SIZE: readonly [number, number] = [1024, 1536];
/** paintings per pose before giving up (counted before each painting) */
export const AC_PERSONA_TRIES = 2;
/** the stored cut-out's longest side */
export const AC_PERSONA_STORED_MAX = 1024;

/**
 * Client 2026-12-12: the persona TYPES are data, not code — each planet gets its own set of choices (8 per planet, all
 * different directions: futuristic, divine, isekai, … with exactly one "safe" casual option), designed 8 at a time and
 * kept in acPersonaTypesData.ts (the design work fills it). A type: its id, the planet it belongs to, the Japanese name, the
 * prompt text (`outfit`: what they wear and carry — worn / on the belt / on the back, NEVER in the hands), the main
 * colour (palette id), the sample picture, `backdrop` (the type's pre-made place: the gacha's choice screen shows each
 * painted persona standing in it — the persona itself stays transparent) and `safe` for the one easy pick. The 8 types of 2026-12-11 stay only as test
 * data (planet 'test').
 */
export type AcPersonaTypeId = string;
export type AcPersonaType = { id: AcPersonaTypeId; planet: string; ja: string; outfit: string; colour: string; sample?: string | null; backdrop?: string | null; safe?: boolean };
export const AC_PERSONA_TYPES: readonly AcPersonaType[] = AC_PERSONA_TYPE_DATA as unknown as readonly AcPersonaType[];
export const acPersonaType = (id: string | null | undefined): AcPersonaType | undefined => AC_PERSONA_TYPES.find((t) => t.id === id);
/** the type's backdrop for the choice screen (a web path), when the design made one */
export const acBackdropOf = (id: string | null | undefined): string | null => acPersonaType(id)?.backdrop ?? null;
/** a planet's choices (the test set when the planet has none yet) */
export function acPersonaTypesOf(planet?: string | null): readonly AcPersonaType[] {
  const own = planet ? AC_PERSONA_TYPES.filter((t) => t.planet === planet) : [];
  return own.length ? own : AC_PERSONA_TYPES.filter((t) => t.planet === 'test');
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
/**
 * The member's type when they have not chosen one (until the choice screen exists): the choice of that planet whose
 * main colour is their member colour, else a fixed one from their id. A chosen type (`chosen`, kept by the choice
 * screen) always wins when it is in the table.
 */
export function acPersonaTypeOf(o: { colour?: string | null; id: string; planet?: string | null; chosen?: string | null }): AcPersonaTypeId {
  if (o.chosen && acPersonaType(o.chosen)) return o.chosen;
  const set = acPersonaTypesOf(o.planet);
  const byColour = o.colour ? set.find((t) => t.colour === o.colour) : undefined;
  return (byColour ?? set[hash(o.id) % set.length]).id;
}

export type AcPersonaPose = { url: string; /** width / height */ aspect: number; /** where the item floats, just above the palm (fractions) */ palm: [number, number] };
export type AcPersonaRecord = {
  /** the look it was made for */
  of: string;
  type: AcPersonaTypeId;
  stand?: AcPersonaPose;
  fly?: AcPersonaPose;
  /** paintings so far, per pose (counted before each painting) */
  tries?: { stand?: number; fly?: number };
  /** every try of the standing pose failed: no persona (the app keeps the look) */
  failed?: boolean;
};

const poseOf = (v: unknown): AcPersonaPose | undefined => {
  const p = v as AcPersonaPose | null;
  return p && typeof p.url === 'string' && typeof p.aspect === 'number' && Array.isArray(p.palm) && p.palm.length === 2 ? { url: p.url, aspect: p.aspect, palm: [Number(p.palm[0]), Number(p.palm[1])] } : undefined;
};
export function acPersonaRecordOf(json: Record<string, unknown> | null | undefined): AcPersonaRecord | null {
  const raw = json?.[AC_PERSONA_KEY];
  let r: unknown = raw;
  if (typeof raw === 'string') {
    try {
      r = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  const o = r as Partial<AcPersonaRecord> | null;
  if (!o || typeof o.of !== 'string' || typeof o.type !== 'string') return null;
  return { of: o.of, type: o.type, stand: poseOf(o.stand), fly: poseOf(o.fly), tries: o.tries ?? {}, ...(o.failed ? { failed: true } : {}) };
}

/** what the app reads (the web's AcPersona): only the look worn now, only once the standing picture is made */
export type AcPersonaView = { stand: { src: string; aspect: number; palm: [number, number] }; fly: { src: string; aspect: number; palm: [number, number] } | null };
export function acPersonaViewOf(json: Record<string, unknown> | null | undefined, look: string | null | undefined): AcPersonaView | null {
  const r = acPersonaRecordOf(json);
  if (!r || !look || r.of !== look || !r.stand) return null;
  const v = (p: AcPersonaPose) => ({ src: p.url, aspect: p.aspect, palm: p.palm });
  return { stand: v(r.stand), fly: r.fly ? v(r.fly) : null };
}

/** the switch: AC_PERSONA=on for everyone, or a tester's own 〔ACペルソナ〕 */
export function acPersonaOn(u: { tester?: boolean | null; flag?: string | null } | null | undefined, switchOn: string | undefined): boolean {
  if ((switchOn ?? '').trim().toLowerCase() === 'on') return true;
  return !!u?.tester && u.flag === '1';
}

/** is there still something to paint for this look? */
export function acPersonaToMake(r: AcPersonaRecord | null, look: string): 'stand' | 'fly' | null {
  if (!r || r.of !== look) return 'stand';
  if (r.failed) return null;
  if (!r.stand) return (r.tries?.stand ?? 0) < AC_PERSONA_TRIES ? 'stand' : null;
  if (!r.fly) return (r.tries?.fly ?? 0) < AC_PERSONA_TRIES ? 'fly' : null;
  return null;
}

/**
 * The palm point on a cut-out (alpha, row-major, w × h), the persona's rule: the open palm is the character's LEFT hand,
 * held out on the picture's RIGHT side at about waist-to-chest height, the furthest reach of the silhouette there. Found
 * as the right-most solid column between 22% and 62% of the figure's height (the arm and hand), then the top of the hand
 * above it; the item floats a hand's size above the palm. Same rule as the lab's MediaPipe fallback (palm.py silhouette),
 * which placed all 16 lab pictures within a hand of the detector's point. Fractions of the picture.
 */
export function acPalmOf(alpha: Uint8Array | number[], w: number, h: number, flying = false): { x: number; y: number; palm: [number, number] } | null {
  const solid = (x: number, y: number) => alpha[y * w + x] > 128;
  let top = -1;
  let bot = -1;
  for (let y = 0; y < h && top < 0; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { top = y; break; }
  for (let y = h - 1; y >= 0 && bot < 0; y--) for (let x = 0; x < w; x++) if (solid(x, y)) { bot = y; break; }
  if (top < 0 || bot <= top) return null;
  const H = bot - top;
  // flying: the body is diagonal, the hand can sit higher
  const from = Math.round(top + (flying ? 0.1 : 0.22) * H);
  const to = Math.round(top + (flying ? 0.62 : 0.62) * H);
  let best: [number, number] | null = null;
  for (let y = from; y <= to; y++) {
    let r = -1;
    for (let x = w - 1; x >= 0; x--)
      if (solid(x, y)) {
        r = x;
        break;
      }
    if (r >= 0 && (!best || r > best[0])) best = [r, y];
  }
  if (!best || best[0] < w * 0.45) return null;
  const [rx, ry] = best;
  // the hand's top: walk up along the hand's columns while solid
  let yy = ry;
  const band = Math.max(2, Math.round(w * 0.03));
  const colSolid = (y: number) => {
    for (let x = Math.max(0, rx - band); x <= rx; x++) if (solid(x, y)) return true;
    return false;
  };
  while (yy > top && colSolid(yy - 1)) yy--;
  // the hand's size on these full-body cut-outs (the lab's 16: 6〜9% of the width); the palm's centre about a hand in
  // from the furthest reach (the fingertips / the hand's edge)
  const size = w * 0.075;
  const palmX = rx - size * 0.85;
  const palmY = yy + size * 0.3;
  const x = palmX;
  const y = palmY - 1.1 * size;
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  return { x: r4(x / w), y: r4(Math.max(0, y) / h), palm: [r4(palmX / w), r4(palmY / h)] };
}

/** POST /me/tester/ac-persona */
export const TesterAcPersonaBody = z.object({ on: z.boolean(), again: z.boolean().optional() });
export type TesterAcPersonaBody = z.infer<typeof TesterAcPersonaBody>;

/**
 * Client 2026-12-12 (the coordinator: AC personas come through the planet look gacha): with the persona on for a member,
 * the gacha (POST /me/look/gacha, LookGen 'ac') paints the planet's AC persona types (acPersonaTypesOf(planet), 8)
 * from their photo, standing, palm up — the one they pick IS their look and their standing persona. Kept: which gacha
 * pictures are AC personas of which type (`ac.looks`: { url: type }, the latest pull's), and the type of the one picked
 * (`ac.type`, set at /me/look/steps/base) — the persona's flying pose and a repaint after look steps use that type.
 */
export const AC_LOOKS_KEY = 'ac.looks';
export const AC_CHOSEN_KEY = 'ac.type';
export function acLooksOf(json: Record<string, unknown> | null | undefined): Record<string, string> {
  const raw = json?.[AC_LOOKS_KEY];
  try {
    const o = typeof raw === 'string' ? (JSON.parse(raw) as unknown) : raw;
    return o && typeof o === 'object' ? (o as Record<string, string>) : {};
  } catch {
    return {};
  }
}
