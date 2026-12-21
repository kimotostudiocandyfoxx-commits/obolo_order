'use client';

import { BluenaShelf } from '@/components/bluena/BluenaShelf';
import type { CardItem } from '@/lib/moonchat/workCard';
export { toCard } from '@/lib/bluena/shelfModel';

/**
 * The Bluena picker inside a chat (Bati chat and friend chat): the SAME compact shelf as the plaza (components/bluena/BluenaShelf.tsx) in 'send' mode:
 * the dome browser's folders as rows of round thumbnails, tap = select (up to 4; a bundle counts as one), 'おくる' / 'やめる'. Slides up over the chat (<= 55% of its
 * height on an iPad, <= 70% on a phone). `w` is kept for the existing call sites (the shelf measures its own box).
 */
export function BluenaSheet({ open, onSend, onClose, initialSel }: { open: boolean; w?: number; onSend: (items: CardItem[]) => void; onClose: () => void; initialSel?: string[] }) {
  return <BluenaShelf mode="send" open={open} position="absolute" onSend={onSend} onClose={onClose} initialSel={initialSel} />;
}
