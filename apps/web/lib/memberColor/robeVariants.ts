import type { MemberColorId } from '@/lib/planet/memberColor';
import type { RobeStyle } from './robeRecolour';

/**
 * ROBE REPAINT variants (stage 3B round 4). The core makes ONE repainted copy of a member's figure for the colour + style they confirmed (the image model repaints the robe, only the
 * robe is composited over the original figure) and serves its url as `robeFigureUrl`. When a variant is registered here for (figure url, colour, style) the recolour loader draws that picture
 * instead of recolouring in code; without one (flag off, still being made, failed, another colour) nothing changes. Pure registry, no DOM.
 */
const variants = new Map<string, string>();
const key = (figureUrl: string, color: MemberColorId, style: RobeStyle) => `${figureUrl}|${color}|${style}`;
export const registerRobeVariant = (figureUrl: string | null | undefined, color: MemberColorId | null | undefined, style: RobeStyle | null | undefined, variantUrl: string | null | undefined): void => {
  if (figureUrl && color && style && variantUrl) variants.set(key(figureUrl, color, style), variantUrl);
};
export const robeVariantFor = (figureUrl: string, color: MemberColorId, style: RobeStyle): string | null => variants.get(key(figureUrl, color, style)) ?? null;
export const clearRobeVariants = (): void => variants.clear();
