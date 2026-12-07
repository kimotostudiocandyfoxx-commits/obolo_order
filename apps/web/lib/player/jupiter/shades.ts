/**
 * パーティー (client 2026-12-07: 「キャラも全員グラサンなどをかけてて、ちょっとパーティーっぽい感じにする」): where party
 * sunglasses sit on a chibi, as fractions of its picture — `y` the eye line, `cx` the centre between the eyes, `w` the
 * glasses' width (of the picture's width). The residents were measured by eye on their chibi pictures
 * (public/planets/sample/chibi-*.webp); the ones who already wear sunglasses get none (null). A member's chibi is a
 * 2-heads figure made the same way, so it takes the default.
 */
export interface Shades {
  y: number;
  cx: number;
  w: number;
}

export const MEMBER_SHADES: Shades = { y: 0.235, cx: 0.5, w: 0.4 };

const CAST: Readonly<Record<string, Shades | null>> = {
  bossg: null,
  hatg: null,
  kimorin: null,
  longg: null,
  mikie: null,
  misako: null,
  brother: { y: 0.215, cx: 0.5, w: 0.36 },
  croco: { y: 0.175, cx: 0.47, w: 0.26 },
  ebi: { y: 0.3, cx: 0.55, w: 0.34 },
  freezy: { y: 0.25, cx: 0.48, w: 0.3 },
  gari: { y: 0.27, cx: 0.5, w: 0.44 },
  hipokin: { y: 0.125, cx: 0.5, w: 0.26 },
  ika: { y: 0.245, cx: 0.5, w: 0.34 },
  kaiser: { y: 0.335, cx: 0.45, w: 0.24 },
  kani: { y: 0.43, cx: 0.6, w: 0.3 },
  monban: { y: 0.27, cx: 0.5, w: 0.32 },
  onimonk: { y: 0.215, cx: 0.53, w: 0.28 },
  sapon: { y: 0.29, cx: 0.5, w: 0.5 },
  shari: { y: 0.24, cx: 0.48, w: 0.5 },
  sister: { y: 0.24, cx: 0.52, w: 0.26 },
  uni: { y: 0.38, cx: 0.47, w: 0.44 },
  user: null,
};

/** the shades for a chibi picture url (a resident's by its file name; anyone else: the member default) */
export function shadesFor(src: string | null): Shades | null {
  if (!src) return null;
  const m = /chibi-([a-z]+)\.webp/.exec(src);
  if (m && m[1] in CAST) return CAST[m[1]];
  return MEMBER_SHADES;
}
