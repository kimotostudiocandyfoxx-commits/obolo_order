/**
 * Member colour (owner 2026-12-19, DECISIONS-LATEST §7): every user has ONE of 8 soft colours. It tints only one lead part of their own
 * place, so it never gets garish: Jupiter's My Tree foliage (hue shift, the painting's brightness / saturation kept) and Mercury's My
 * Island conch (its pink drawn toward the colour). Visitors see the host's colour. No picker UI, no unlock logic, no other uses yet.
 * Pure data, no DOM.
 */
export const MEMBER_COLOR_IDS = ['sakura', 'coral', 'tamago', 'wakaba', 'mint', 'sky', 'fuji', 'ruri'] as const;
export type MemberColorId = (typeof MEMBER_COLOR_IDS)[number];
export type MemberColor = { id: MemberColorId; nameJa: string; hex: string };
/** the palette: each colour is the representative body colour of that planet's clean redrawn disc (public/ui/planets/wc, owner picks 2026-12-22; design/spec/planet-discs.md). Soft, gentle: さくら is a pink, never a strong red; るり replaced すな (owner 12/19). Venus's こーらる is a light apricot orange and わかば is Jupiter's olive-sage stripe: the names are kept (saved member colours use the ids); the Moon is not colour-coded */
export const MEMBER_COLORS: Record<MemberColorId, MemberColor> = {
  sakura: { id: 'sakura', nameJa: 'さくら', hex: '#F5889E' },
  coral: { id: 'coral', nameJa: 'コーラル', hex: '#F5AC6A' },
  tamago: { id: 'tamago', nameJa: 'たまご', hex: '#FBD76A' },
  wakaba: { id: 'wakaba', nameJa: 'わかば', hex: '#BBCD82' },
  mint: { id: 'mint', nameJa: 'ミント', hex: '#5CC9C6' },
  sky: { id: 'sky', nameJa: 'そら', hex: '#A9D9F2' },
  fuji: { id: 'fuji', nameJa: 'ふじ', hex: '#D1B5F7' },
  ruri: { id: 'ruri', nameJa: 'るり', hex: '#6591F2' },
};
export const isMemberColorId = (s: unknown): s is MemberColorId => typeof s === 'string' && (MEMBER_COLOR_IDS as readonly string[]).includes(s);
const hash = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
};
/** the default colour for a user who has not chosen one: deterministic from the user id (the same id always gets the same colour) */
export const memberColorOf = (userId: string): MemberColorId => MEMBER_COLOR_IDS[hash(`mc:${userId}`) % MEMBER_COLOR_IDS.length];
/** lab override ?mcolor=<id> (else null) */
export const memberColorFromSearch = (search: string): MemberColorId | null => {
  const v = new URLSearchParams(search).get('mcolor');
  return isMemberColorId(v) ? v : null;
};

// ---- colour maths (hex <-> hsl), so a tint keeps the painting's own brightness and saturation ------------------------------------------
type HSL = [number, number, number];
export function hexToHsl(hex: string): HSL {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function hslToHex([h, s, l]: HSL): string {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v: number) => Math.round(Math.min(1, Math.max(0, v + m)) * 255).toString(16).padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}
/** My Tree's foliage colour (the leaf tint, MeadowCanvas aCrown): the member colour's hue at the painted green's perceived brightness, the
 *  colour's own soft saturation (a soft colour stays soft, capped so nothing gets loud). わかば gives the tree's own green. */
export const TREE_GREEN = '#74c75a';
const TREE_TUNE: Partial<Record<MemberColorId, { hue?: number; sat: number; lift: number }>> = {
  tamago: { hue: 48, sat: 0.72, lift: 0.15 },
  mint: { hue: 160, sat: 0.46, lift: 0.06 },
  ruri: { hue: 228, sat: 0.56, lift: -0.03 },
};
const luma = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return 0.3 * ((n >> 16) & 255) / 255 + 0.55 * ((n >> 8) & 255) / 255 + 0.15 * (n & 255) / 255;
};
export function treeTintOf(id: MemberColorId): string {
  if (id === 'wakaba') return TREE_GREEN;
  const [h0, s] = hexToHsl(MEMBER_COLORS[id].hex);
  // the colour's own softness, a little lifted so warm hues do not go muddy under the painted shade, never loud; three tuned by eye
  // (owner 12/19): たまご egg-yellow not mustard, ミント fresh not dusty; るり (owner 12/19, replaced すな) a soft indigo apart from そら and ふじ
  const tune = TREE_TUNE[id];
  const h = tune?.hue ?? h0, sat = tune?.sat ?? Math.min(0.62, s + 0.06);
  // the same PERCEIVED brightness as the green (a blue at the green's HSL lightness reads much darker), a touch lighter where tuned
  const want = luma(TREE_GREEN) + (tune?.lift ?? 0);
  let lo = 0.3, hi = 0.92;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (luma(hslToHex([h, sat, mid])) < want) lo = mid;
    else hi = mid;
  }
  // the leaf shader warms its lit side (+0.08 / +0.07 / -0.04): take a little of that warmth out first so さくら stays pink, そら blue
  const n = parseInt(hslToHex([h, sat, (lo + hi) / 2]).slice(1), 16);
  const ch = (v: number, d: number) => Math.round(Math.min(255, Math.max(0, v - d * 255))).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255, 0.05)}${ch((n >> 8) & 255, 0.045)}${ch(n & 255, -0.03)}`;
}
/** the colour My Island's pink conch paint is drawn toward (reefWorld memberTint): the member colour with a little more body where it is
 *  greyish (ミント), so it always reads apart from the plain conch, never loud */
export function conchTintOf(id: MemberColorId): string {
  const [h, s, l] = hexToHsl(MEMBER_COLORS[id].hex);
  return hslToHex([h, Math.max(s, 0.52), l]);
}
