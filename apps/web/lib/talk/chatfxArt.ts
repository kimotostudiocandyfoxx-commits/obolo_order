/**
 * client 2026-12-08 — the painted pieces of the chat's strong moments (design/chatfx-art-queue.json, GPT-Image-2.5
 * Sunburst): arm swaps, gag face parts, mood backdrops, kept as public/ui/chatfx/<id>.webp. A family may have several
 * pictures (<id>.webp, <id>-b.webp …): the variant letter picks one, the code varies the rest. Not painted yet: the
 * layer draws itself in code (faces, backdrops) or is left out (arms).
 */
export const CHATFX_ART: ReadonlySet<string> = new Set<string>([]);

/** the picture for a family and a variant ('a' = <id>, else <id>-<v> when it exists, else <id>) */
export function chatfxArt(id: string, variant = 'a'): string | null {
  if (!id) return null;
  const v = `${id}-${variant}`;
  if (variant !== 'a' && CHATFX_ART.has(v)) return `/ui/chatfx/${v}.webp`;
  return CHATFX_ART.has(id) ? `/ui/chatfx/${id}.webp` : null;
}
