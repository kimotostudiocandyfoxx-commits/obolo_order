/**
 * 「おしのびグラス」: the sunglasses every member with a face wears (mandatory under 18; 18+ may choose none). Mask / animal characters skip the step.
 * Ids are the profile field `glassesId` (null = none). Drawn as inline SVG in components/profile/Glasses.tsx.
 */
export const GLASSES = [
  { id: 'round', ja: 'まる' }, { id: 'square', ja: 'しかく' }, { id: 'cat', ja: 'キャット' }, { id: 'hexagon', ja: 'ろっかく' },
  { id: 'heart', ja: 'ハート' }, { id: 'star', ja: 'ほし' }, { id: 'oval', ja: 'ほそめ' }, { id: 'visor', ja: 'バイザー' },
] as const;
export type GlassesId = (typeof GLASSES)[number]['id'];
export const GLASSES_IDS: readonly GlassesId[] = GLASSES.map((g) => g.id);
export const isGlassesId = (s: unknown): s is GlassesId => typeof s === 'string' && (GLASSES_IDS as readonly string[]).includes(s);
export const glassesJa = (id: string | null) => (id ? GLASSES.find((g) => g.id === id)?.ja ?? '' : 'なし');
