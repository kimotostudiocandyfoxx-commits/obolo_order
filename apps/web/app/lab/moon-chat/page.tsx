'use client';

import dynamic from 'next/dynamic';
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { labStickerSet } from '@/lib/moonchat/labStickers';

/**
 * /lab/moon-chat: the Moon's expressive 1-1 chat as an OVERLAY on the plaza (dummy friends through lib/core/chat/chatMock; not wired to the core).
 * The view is transparent: here a static moon-plaza picture stands in for the live 3D canvas behind it (?sky=gradient: a plain dark gradient).
 * Spec: design/spec/moon-core/MOONCHAT-STAGE1.md, STICKERS-DESIGN.md.
 *   ?friend=e01..d05      the speaker (12 fictional test friends; e01, e03, e07 have real stickers, the others the flat chibi)
 *   ?stickers=off         use the flat chibi even where stickers exist       ?mouth=vector  vector mouth on the flat chibi (fallback only)
 *   ?say=<text>           the friend's first line ('' = none: the empty state)    ?img=1  the friend's first message is a picture
 *   ?unread=3             the friend wrote 3 lines before you opened the chat   ?enter=1  hand-over: approach -> cutover -> idle
 *   ?effects=normal|reduced  the viewer's local setting                         ?offline=1  simulate no network    ?failfirst=1  the first send fails (tap it to retry)
 *   ?chrome=0 hide the lab buttons     ?light=1 light mode     ?sky=gradient
 */
const MoonChatView = dynamic(() => import('@/components/moonchat/MoonChatView').then((m) => m.MoonChatView), { ssr: false });

function Lab() {
  const q = useSearchParams();
  const enter = q.get('enter') === '1';
  const friend = q.get('friend') ?? 'e01';
  const stickers = useMemo(() => (q.get('stickers') === 'off' ? null : labStickerSet(friend)), [q, friend]);
  const mySet = useMemo(() => (q.get('stickers') === 'off' ? null : labStickerSet('e01')), [q]);
  const sky = q.get('sky') === 'gradient' ? 'linear-gradient(#0b0a24, #1c1b4a 60%, #2a2750)' : 'url(/talk/bg-moon-plaza-wide.webp) center/cover #0b0a24';
  return (
    <div style={{ position: 'fixed', inset: 0, background: sky }}>
      <MoonChatView
        friendId={friend}
        stickers={stickers}
        mySet={mySet}
        firstLine={q.get('say') ?? undefined}
        firstImage={q.get('img') === '1' ? '/art/cover-moon.jpg' : undefined}
        unread={Number(q.get('unread') ?? 0) || 0}
        mouth={q.get('mouth') === 'vector'}
        effects={q.get('effects') === 'reduced' ? 'reduced' : q.get('effects') === 'normal' ? 'normal' : undefined}
        chrome={q.get('chrome') == null ? undefined : q.get('chrome') !== '0'}
        autoCutover={enter ? 1200 : 0}
        enterFrom={null}
        sim={{ offline: q.get('offline') === '1', failFirstSend: q.get('failfirst') === '1' }}
      />
    </div>
  );
}

export default function MoonChatLabPage() {
  return (
    <Suspense fallback={null}>
      <Lab />
    </Suspense>
  );
}
