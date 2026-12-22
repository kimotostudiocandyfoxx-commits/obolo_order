/**
 * The 'work-card' message: something from your Bluena shelf sent into a chat (a friend's or Bati's). Backward compatible: it rides on the existing
 * kind 'work' (workId = the first item) and carries the card in `meta.wc`; a client that does not know it still sees an ordinary work message.
 *
 * Open rules (owner 12/21, design only; nothing is enforced server-side yet):
 *  - You may send your OWN works and COLLECTED works, by reference (the picture is never copied into the chat).
 *  - A collected work disappears from the chat's preview when its creator deletes it (the card then shows 'みられなくなりました').
 *  - Adult or blocked items cannot be sent (the picker does not offer them).
 *  - Sending costs no mana.
 *  - In the Bati chat the card is context for Bati ('これをもとにつくって' later). A real-person face image as a generation input is a legal item: blocked for now.
 *  - Up to 4 items per send; a bundle counts as one.
 */
export const WORKCARD_MAX = 4;
export type CardItem = { id: string; title: string; kind: 'art' | 'song' | 'bundle'; imageUrl?: string; /** a picture / video from the phone (local mock) */ media?: 'image' | 'video'; durationS?: number; videoUrl?: string; /** width / height of the picture (a bounded frame that keeps its shape) */ aspect?: number; /** size in bytes (the saved copy's share of the bag) */ bytes?: number; /** the sender's planet (where a saved copy goes) */ planet?: string; /** bundle: the collage (up to 4 pictures) */ collage?: string[]; count?: number };
export type WorkCardMeta = { v: 1; items: CardItem[] };

export const toggleSelect = (sel: readonly string[], id: string, max = WORKCARD_MAX): string[] =>
  sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= max ? [...sel] : [...sel, id];

export function workCardMeta(items: readonly CardItem[]): { meta: { wc: WorkCardMeta }; workId: string } | null {
  const list = items.slice(0, WORKCARD_MAX);
  if (!list.length) return null;
  return { workId: list[0].id, meta: { wc: { v: 1, items: list } } };
}
export function readWorkCard(meta: unknown): WorkCardMeta | null {
  const wc = (meta as { wc?: unknown } | null)?.wc as Partial<WorkCardMeta> | undefined;
  if (!wc || wc.v !== 1 || !Array.isArray(wc.items)) return null;
  const items = wc.items
    .filter((i): i is CardItem => !!i && typeof i.id === 'string' && typeof i.title === 'string' && (i.kind === 'art' || i.kind === 'song' || i.kind === 'bundle'))
    .slice(0, WORKCARD_MAX);
  return items.length ? { v: 1, items } : null;
}
