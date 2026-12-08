/**
 * client 2026-12-08 — the painted pieces of the chat's strong moments (design/chatfx-art-queue.json, GPT-Image-2.5
 * Sunburst): arm swaps, gag face parts, mood backdrops, kept as public/ui/chatfx/<id>.webp. A family may have several
 * pictures (<id>.webp, <id>-b.webp …): the variant letter picks one, the code varies the rest. Not painted yet: the
 * layer draws itself in code (faces, backdrops) or is left out (arms).
 */
export const CHATFX_ART: ReadonlySet<string> = new Set<string>([
  // arms (2026-12-08 run: arm-muscle-ok's cut failed — repainting; fx-gag-face 微妙 — repainting, the vector face meanwhile)
  'arm-demon',
  'arm-muscle-crossed',
  'arm-muscle-fist',
  'arm-muscle-flex',
  'arm-muscle-peace',
  'arm-muscle-thumbs',
  'arm-robot',
  'arm-rune',
  'fx-heroic-eyes',
  'fx-tears',
  'bg-celebrate',
  'bg-laugh',
  'bg-love',
  'bg-magic',
  'bg-storm',
  'bg-surprise',
]);

/** the picture for a family and a variant ('a' = <id>, else <id>-<v> when it exists, else <id>) */
export function chatfxArt(id: string, variant = 'a'): string | null {
  if (!id) return null;
  const v = `${id}-${variant}`;
  if (variant !== 'a' && CHATFX_ART.has(v)) return `/ui/chatfx/${v}.webp`;
  return CHATFX_ART.has(id) ? `/ui/chatfx/${id}.webp` : null;
}
