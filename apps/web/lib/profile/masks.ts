/**
 * Full-face masks (owner 2026-12-22): junior high may choose ONLY from these (no photo, no animal); elementary: masks or animals; everyone else may pick one too.
 * Eight hand-drawn (inline SVG, components/profile/Glasses.tsx MaskShape) masks that cover the whole face. Avatar kind `fullmask` (PROPOSED for the contract; the core's rig masks
 * - fasnacht greek hahoe kente kitsune lucha oni opera topeng venice visor shades cloth, public/rig/member-43/masks - are painted 3D head textures, not used here).
 */
export const MASKS = [
  { id: 'kitsune', ja: 'きつね' }, { id: 'oni', ja: 'おに' }, { id: 'smile', ja: 'えがお' }, { id: 'cat', ja: 'ねこ' },
  { id: 'moon', ja: 'つき' }, { id: 'star', ja: 'ほし' }, { id: 'rabbit', ja: 'うさぎ' }, { id: 'plain', ja: 'しろ' },
  // half-face styles: only as a 結社のしるし item (never an avatar on their own)
  { id: 'domino', ja: 'ドミノ', half: true }, { id: 'veil', ja: 'ベール', half: true },
] as const;
export type MaskItem = { id: MaskId; ja: string; half?: boolean };
export type MaskId = (typeof MASKS)[number]['id'];
/** the masks that cover the whole face (the avatar choices of the under-18 paths) */
export const FULL_MASKS = MASKS.filter((x) => !('half' in x && x.half));
export const MASK_IDS: readonly MaskId[] = MASKS.map((m) => m.id);
export const isMaskId = (s: unknown): s is MaskId => typeof s === 'string' && (MASK_IDS as readonly string[]).includes(s);
export const maskJa = (id: string) => MASKS.find((m) => m.id === id)?.ja ?? '';
