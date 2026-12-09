import type { TalkLook } from '@obolo/shared';

/**
 * Client 2026-12-09: a ダチ who has no look of their own yet no longer borrows the muscular stand-in
 * (/talk/friend/stand.webp). They stand as a quiet hooded silhouette in their own colour, with a soft moon rim on one
 * side — on the same 440×900 canvas as the talk cast (feet at the bottom, headroom above), so the stage places it like
 * any other look. Drawn here (an SVG data URL): no painting, nothing to load.
 */

const W = 440;
const H = 900;

/** #rrggbb → [r,g,b] (anything else: a calm moon grey) */
function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [170, 180, 210];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (a: [number, number, number], b: [number, number, number], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as [number, number, number];
const css = (c: [number, number, number], a = 1) => (a >= 1 ? `rgb(${c.join(',')})` : `rgba(${c.join(',')},${a})`);

/** the silhouette's SVG (exported for the test) */
export function silhouetteSvg(color: string): string {
  const base = rgb(color);
  const night: [number, number, number] = [14, 18, 46];
  const body = mix(base, night, 0.62);
  const deep = mix(base, night, 0.82);
  const rim = mix(base, [236, 242, 255], 0.55);
  // a hooded figure, feet at y≈892, head top at y≈178 (the cast's stand box)
  const cloak = 'M220 178c-58 0-96 46-98 104-1 30 8 54 22 72-44 22-72 64-84 118-14 66-18 160-20 270-1 56 10 112 30 150h300c20-38 31-94 30-150-2-110-6-204-20-270-12-54-40-96-84-118 14-18 23-42 22-72-2-58-40-104-98-104z';
  const face = 'M220 236c-34 0-58 30-58 66 0 38 26 66 58 66s58-28 58-66c0-36-24-66-58-66z';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    '<defs>',
    `<linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${css(body)}"/><stop offset="1" stop-color="${css(deep)}"/></linearGradient>`,
    `<linearGradient id="r" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${css(rim, 0.95)}"/><stop offset=".22" stop-color="${css(rim, 0)}"/></linearGradient>`,
    `<radialGradient id="f" cx=".5" cy=".42" r=".6"><stop offset="0" stop-color="${css(night, 0.95)}"/><stop offset="1" stop-color="${css(deep, 0.9)}"/></radialGradient>`,
    '</defs>',
    `<path d="${cloak}" fill="url(#b)"/>`,
    `<path d="${cloak}" fill="url(#r)"/>`,
    `<path d="${cloak}" fill="none" stroke="${css(rim, 0.55)}" stroke-width="3"/>`,
    `<path d="${face}" fill="url(#f)"/>`,
    // two soft lights where the eyes would be, and a seam of light down the cloak in the colour
    `<circle cx="200" cy="306" r="5" fill="${css(rim, 0.85)}"/><circle cx="240" cy="306" r="5" fill="${css(rim, 0.85)}"/>`,
    `<path d="M220 392v470" stroke="${css(base, 0.45)}" stroke-width="3" stroke-linecap="round"/>`,
    '</svg>',
  ].join('');
}

/** a look for a ダチ without one: the silhouette in their colour */
export function silhouetteLook(id: string, color: string): TalkLook {
  const stand = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(silhouetteSvg(color))}`;
  return { of: `silhouette-${id}`, stand, faces: { normal: { kind: 'image', url: stand } } };
}

/** the old muscular stand-in (a stored look may still point at it): treated as no look */
export const isFriendStandIn = (look: { of?: string | null; stand?: string | null } | null | undefined): boolean =>
  !!look && (look.of === 'cast-friend' || /\/talk\/friend\//.test(look.stand ?? ''));

/** a ダチ's look, or their silhouette when they have none (or only the old stand-in) */
export function dachiLookOr<T extends { of?: string | null; stand?: string | null }>(look: T | null | undefined, id: string, color: string): T | TalkLook {
  return look && look.stand && !isFriendStandIn(look) ? look : silhouetteLook(id, color);
}
