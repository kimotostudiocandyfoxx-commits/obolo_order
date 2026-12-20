'use client';

import dynamic from 'next/dynamic';
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { demoStickerSet } from '@/lib/moonchat/stickers';

/**
 * /lab/moon-chat: the Moon's expressive 1-1 chat as an OVERLAY on the plaza (dummy friends through lib/core/chat/chatMock; not wired to the core).
 * The view is transparent: here a static moon-plaza picture stands in for the live 3D canvas behind it (?sky=gradient: a plain dark gradient).
 * Spec: design/spec/moon-core/MOONCHAT-STAGE1.md.
 *   ?friend=e01..d05      the speaker (12 fictional test friends)       ?effects=normal|reduced  the viewer's local setting エフェクト ふつう / ひかえめ
 *   ?say=<text>           the friend's first line ('' = none)           ?enter=1  the hand-over: approach -> cutover -> idle (the figure takes over from the 3D friend)
 *   ?stickers=demo        the sticker path with a plumbing-demo set     ?mouth=vector|0   vector mouth overlay on the flat chibi (default) / none
 *   ?backdrop=1           the stage-1 mood plates (comparison only)     ?chrome=0  hide the lab buttons      ?light=1  light mode
 */
const MoonChatView = dynamic(() => import('@/components/moonchat/MoonChatView').then((m) => m.MoonChatView), { ssr: false });

function Lab() {
  const q = useSearchParams();
  const enter = q.get('enter') === '1';
  const friend = q.get('friend') ?? 'e01';
  const stickers = useMemo(() => (q.get('stickers') === 'demo' ? demoStickerSet(friend) : null), [q, friend]);
  const sky = q.get('sky') === 'gradient' ? 'linear-gradient(#0b0a24, #1c1b4a 60%, #2a2750)' : 'url(/talk/bg-moon-plaza-wide.webp) center/cover #0b0a24';
  return (
    <div style={{ position: 'fixed', inset: 0, background: sky }}>
      <MoonChatView
        friendId={friend}
        effects={q.get('effects') === 'reduced' ? 'reduced' : q.get('effects') === 'normal' ? 'normal' : undefined}
        stickers={stickers}
        firstLine={q.get('say') ?? undefined}
        mouth={q.get('mouth') !== '0'}
        chrome={q.get('chrome') == null ? undefined : q.get('chrome') !== '0'}
        backdrop={q.get('backdrop') === '1'}
        autoCutover={enter ? 1200 : 0}
        enterFrom={null}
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
