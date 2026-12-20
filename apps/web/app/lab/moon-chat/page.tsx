'use client';

import dynamic from 'next/dynamic';
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { labPack } from '@/lib/moonchat/labPack';
import { bigPack } from '@/lib/moonchat/stickers';
import { parseOrder } from '@/lib/moonchat/timeline';
import { parseBadge } from '@/components/moonchat/UnreadBadge';
import { parseFrame } from '@/components/moonchat/ArcFrame';

/**
 * /lab/moon-chat: the Moon's expressive 1-1 chat as an OVERLAY on the plaza (dummy friends through lib/core/chat/chatMock; not wired to the core).
 * The view is transparent: here a static moon-plaza picture stands in for the live 3D canvas behind it (?sky=gradient: a plain dark gradient).
 * Spec: design/spec/moon-core/MOONCHAT-STAGE1.md, STICKERS-DESIGN.md.
 *   ?friend=e01..d05      the speaker (12 fictional test friends; e01, e03, e07 have real stickers, the others the flat chibi)
 *   ?stickers=off         use the flat chibi even where stickers exist       ?mouth=vector  vector mouth on the flat chibi (fallback only)
 *   ?say=<text>           the friend's first line ('' = none: the empty state)    ?img=1  the friend's first message is a picture
 *   ?unread=3             the friend wrote 3 lines before you opened the chat   ?enter=1  hand-over: approach -> cutover -> idle
 *   ?effects=normal|reduced  the viewer's local setting                         ?offline=1  simulate no network    ?failfirst=1  the first send fails (tap it to retry)
 *   ?composer=arc|split   arc (default): stickers on an arc above the big mic; split: a strip above the mic     ?kb=1  keyboard open
 *   ?mic=fake|denied|unsupported  fake = a scripted recogniser (text in ?mictext=) so it works with no microphone; default = the browser's own
 *   ?pack=24              your stickers as a pack of 24 (the selector must scale to 20-30+)     ?twoseg=1  the friend's first line has two stickers (a mark)
 *   (the mouth-flap experiment is NOT part of the chat any more: see /lab/moon-chat-flap)
 *   ?motion=talk|happy-talk|surprised-talk|banzai|jump  the friend's first line is sent with that sticker (loops while it is spoken; tap anywhere skips it to the poster)
 *   ?order=top  hidden experiment: newest at the top (default = an ordinary chat: oldest at the top, newest at the bottom, mine right / friend's left)
 *   ?feet=0.5,0.78  where the figure's feet stand (fractions of the stage; in the Moon: the projected feet of the 3D friend)
 *   ?arcframe=1..5  what is painted behind the sticker arc: 1 wash, 2 brush stroke, 3 hanging garland, 4 quilted ribbon, 5 moon cradle (default 1)
 *   ?badge=dab|moon|ribbon  three looks for the new-lines count (with ?unread=3)
 *   ?chrome=0 hide the lab buttons     ?light=1 light mode     ?sky=gradient
 */
const MoonChatView = dynamic(() => import('@/components/moonchat/MoonChatView').then((m) => m.MoonChatView), { ssr: false });

function Lab() {
  const q = useSearchParams();
  const enter = q.get('enter') === '1';
  const friend = q.get('friend') ?? 'e01';
  const stickers = useMemo(() => (q.get('stickers') === 'off' ? null : labPack(friend)), [q, friend]);
  const myPack = useMemo(() => { const pk = q.get('stickers') === 'off' ? null : labPack('e01'); if (!pk) return null; const n = Number(q.get('pack') ?? 0); return n > 8 ? bigPack(pk, n) : pk; }, [q]);
  const motion = q.get('motion');
  const f = (q.get('feet') ?? '').split(',').map(Number);
  const feet = f.length === 2 && f.every((n) => Number.isFinite(n) && n > 0 && n < 1) ? { x: f[0], y: f[1] } : null;
  const two = q.get('twoseg') === '1';
  const sky = q.get('sky') === 'gradient' ? 'linear-gradient(#0b0a24, #1c1b4a 60%, #2a2750)' : 'url(/talk/bg-moon-plaza-wide.webp) center/cover #0b0a24';
  return (
    <div style={{ position: 'fixed', inset: 0, background: sky }}>
      <MoonChatView
        friendId={friend}
        stickers={stickers}
        myPack={myPack}
        composer={q.get('composer') === 'split' ? 'split' : 'arc'}
        keyboard={q.get('kb') === '1'}
        mic={q.get('mic') === 'fake' || q.get('mic') === 'denied' || q.get('mic') === 'unsupported' ? (q.get('mic') as 'fake' | 'denied' | 'unsupported') : undefined}
        micScript={q.get('mictext') ?? undefined}
        firstLine={two ? 'ありがとう。でも、驚いたよ。' : motion ? 'ほら、見て！' : q.get('say') ?? undefined}
        firstMeta={two ? { v: 1, mood: 'joy', slot: 'happy', marks: [{ at: 6, slot: 'surprised' }] } : motion ? { v: 1, mood: 'joy', slot: motion } : undefined}
        firstImage={q.get('img') === '1' ? '/art/cover-moon.jpg' : undefined}
        unread={Number(q.get('unread') ?? 0) || 0}
        mouth={q.get('mouth') === 'vector'}
        effects={q.get('effects') === 'reduced' ? 'reduced' : q.get('effects') === 'normal' ? 'normal' : undefined}
        chrome={q.get('chrome') == null ? undefined : q.get('chrome') !== '0'}
        autoCutover={enter ? 1200 : 0}
        enterFrom={null}
        order={parseOrder(q.get('order'))}
        badge={parseBadge(q.get('badge'))}
        arcFrame={parseFrame(q.get('arcframe'))}
        feet={feet}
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
