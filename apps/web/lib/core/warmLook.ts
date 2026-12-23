import type { StickerPack } from '@/lib/moonchat/stickers';
import { resolveSticker } from '@/lib/moonchat/stickers';
import type { MemberLook } from './memberLook';

/**
 * Stage 5D: recolour the flat picture of a member in their colour BEFORE the chat opens (the plaza knows who is near from the ring), so the hand-over finds it ready and the flat figure never has to
 * wait (and never shows the art's own red robe meanwhile: FlatFigure holds the figure hidden until its picture is recoloured). Idle work, cached by the recolour loader (24 pictures, LRU); a failure is silent.
 * `fig` = the chibi id the chat draws, `pack` = its sticker pack when it has one (the picture shown at rest is the pack's neutral still).
 */
export function warmLookArt(fig: string, look: MemberLook, pack: StickerPack | null): void {
  if (!look.known || !look.mc || look.figureUrl || typeof window === 'undefined') return;
  const mc = look.mc;
  const url = (pack ? resolveSticker(pack, 'neutral')?.still.url : null) ?? `/lab/chibi2d/${fig}.webp`;
  void import('@/lib/memberColor/robeRecolourLoad').then((m) => m.recolouredUrl(url, mc.color, mc.style)).catch(() => undefined);
}
