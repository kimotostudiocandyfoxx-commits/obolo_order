'use client';

import dynamic from 'next/dynamic';
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import type { Level } from '@/lib/moonchat/adapter';

/**
 * /lab/moon-chat: the Moon's expressive 1-1 chat, stage 1 (dummy friends through lib/core/chat/chatMock; not wired to the core).
 * Spec: design/spec/moon-core/EXPRESSIVE-CHAT-INVENTORY.md (stage plan), MOONCHAT-STAGE1.md.
 *   ?friend=e01..d05      the speaker (12 fictional test friends)        ?mode=chat|bubble   (bubble = the latest line only; tap = chat)
 *   ?level=calm|normal|strong  the viewer's dial (default normal = ふつう)  ?say=<text>        the friend's first line ('' = none: they listen)
 *   ?mouth=0              no overlay mouth (body bob only)               ?chrome=0           hide the lab buttons
 *   ?enter=1              the hand-over: the figure scales in from where a 3D friend stood      ?light=1  light mode
 */
const MoonChatView = dynamic(() => import('@/components/moonchat/MoonChatView').then((m) => m.MoonChatView), { ssr: false });

function Lab() {
  const q = useSearchParams();
  const l = q.get('level');
  const level: Level = l === 'calm' || l === 'strong' || l === 'normal' ? { gag: l, show: l } : { gag: 'normal', show: 'normal' };
  const enter = useMemo(() => (q.get('enter') === '1' ? { x: 0.18, y: 0.12, scale: 0.28 } : null), [q]);
  return (
    <div style={{ position: 'fixed', inset: 0 }}>
      <MoonChatView
        friendId={q.get('friend') ?? 'e01'}
        level={level}
        mode={q.get('mode') === 'bubble' ? 'bubble' : 'chat'}
        firstLine={q.get('say') ?? undefined}
        mouth={q.get('mouth') !== '0'}
        chrome={q.get('chrome') == null ? undefined : q.get('chrome') !== '0'}
        enterFrom={enter}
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
