'use client';

import dynamic from 'next/dynamic';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { labPack, lookPack } from '@/lib/moonchat/labPack';
import { bigPack } from '@/lib/moonchat/stickers';
import { parseOrder } from '@/lib/moonchat/timeline';
import { parseSky, skyBackground } from '@/lib/moonchat/sky';
import { parseRevealStyle, parseSpeed } from '@/lib/moonchat/revealStyle';

/**
 * /lab/moon-chat: the Moon's expressive 1-1 chat as an OVERLAY on the plaza (dummy friends through lib/core/chat/chatMock; not wired to the core).
 * The view is transparent: here a still of the CURRENT Moon plaza (lib/moonchat/sky.ts; a screenshot of /lab/moon3d at the chat framing, no figures) stands in for the live 3D canvas behind it.
 * Spec: design/spec/moon-core/MOONCHAT-STAGE1.md, STICKERS-DESIGN.md.
 *   ?core=1 (+ NEXT_PUBLIC_CORE_URL, a core login or ?coreUser=)  your saved profile + ?cf=<n> the n-th core friend's look on the stand-in chibi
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
 *   ?voice=1|0  EXPERIMENTAL read the friend's lines aloud (speechSynthesis, on device; saved)    ?voicelab=1  the small 'こえの設定' tuning sheet
 *   ?reveal=soft-fade|soft-wave|word-bloom|ink-wash|brush-sweep  how the text appears (lab only; default and final: soft-fade)   ?speed=0.7..2.5  reveal speed (default 1.6 = はやい)
 *   ?preview=1|0  じぶんの見え方: your figure plays the line you sent, as the friend sees it, then back (default on; own figure = e01 with the e01 pack)
 *   ?chrome=0 hide the lab buttons     ?light=1 light mode     ?sky=still|gradient (default still: the current plaza)
 */
import { parseMicStyle } from '@/lib/moonchat/micMode';
import { ROUTES } from '@/lib/core/newWorld';
import { useCoreLooks } from '@/lib/core/useCoreLooks';
import { STAND_IN_FIGURE } from '@/components/profile/theme';
import { buildCoreWorld, coreMeId } from '@/lib/core/chat/coreWorld';
const MoonChatView = dynamic(() => import('@/components/moonchat/MoonChatView').then((m) => m.MoonChatView), { ssr: false });

function Lab() {
  const q = useSearchParams();
  const enter = q.get('enter') === '1';
  // core on (NEXT_PUBLIC_CORE_URL + ?core=1) and signed in: YOUR saved profile dresses your figure, and ?cf=<n> picks the n-th friend of the core's ring, drawn from the ring's own look fields (the chat lines stay the lab's dummy ones)
  const cl = useCoreLooks();
  const cf = cl.state === 'ready' ? cl.friends[Math.max(0, Number(q.get('cf') ?? 0) || 0)] ?? null : null;
  // REAL chat (stage 4A): core on + signed in and none of the lab's dummy picks (?cf= / ?friend= / ?dummy=1): the chat is with a real friend of the ring through the core (?with=<user id>, else the first friend)
  const wantReal = cl.state === 'ready' && !q.get('cf') && !q.get('friend') && q.get('dummy') !== '1';
  const meId = wantReal ? coreMeId() : null;
  const peer = wantReal ? cl.friends.find((f) => f.userId === q.get('with')) ?? (q.get('with') ? null : cl.friends[0] ?? null) : null;
  const realWorld = useMemo(() => (meId ? buildCoreWorld(meId) : null), [meId]);
  const real = !!(realWorld && peer);
  const looks = useMemo(() => (cl.state === 'ready' ? { me: cl.me, friend: (real ? peer?.look : cf?.look) ?? null } : undefined), [cl.state, cl.me, cf, real, peer]);
  const friend = real ? peer.figureId : cf?.figureId ?? q.get('friend') ?? 'e01';
  const stickers = useMemo(() => (q.get('stickers') === 'off' ? null : cl.state === 'ready' ? lookPack(friend) : labPack(friend)), [q, friend, cl.state]);
  // core on + signed in: my flat figure is the stand-in my profile shows and the plaza hero wears (STAND_IN_FIGURE), in my saved colour; the demo keeps its own e01
  const myFig = cl.state === 'ready' ? STAND_IN_FIGURE : 'e01';
  const myPack = useMemo(() => { const pk = q.get('stickers') === 'off' ? null : labPack(myFig); if (!pk) return null; const n = Number(q.get('pack') ?? 0); return n > 8 ? bigPack(pk, n) : pk; }, [q, myFig]);
  const motion = q.get('motion');
  const f = (q.get('feet') ?? '').split(',').map(Number);
  const feet = f.length === 2 && f.every((n) => Number.isFinite(n) && n > 0 && n < 1) ? { x: f[0], y: f[1] } : null;
  const two = q.get('twoseg') === '1';
  const [portrait, setPortrait] = useState(false);
  useEffect(() => { const f = () => setPortrait(window.innerHeight > window.innerWidth); f(); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  const kind = q.get('sky') ? parseSky(q.get('sky')) : q.get('light') === '1' ? 'gradient' : 'still'; // light mode: the plain gradient unless ?sky= says otherwise
  const sky = skyBackground(kind, portrait);
  const bdEl = useRef<HTMLDivElement>(null);
  const onBackdrop = useCallback((b: { transform: string; origin: string; ms: number } | null) => {
    const el = bdEl.current; if (!el) return;
    el.style.transition = b ? `transform ${b.ms}ms cubic-bezier(.4,0,.2,1)` : 'none';
    el.style.transformOrigin = b ? b.origin : '50% 50%';
    el.style.transform = b ? b.transform : 'none';
  }, []);
  if (cl.state === 'loading') return <div data-loading style={{ position: 'fixed', inset: 0, background: sky }} />; // the core is answering: no dummy chat flashes first
  if (wantReal && !peer) {
    // real mode with nobody to talk to yet: one quiet door to the ダチ screen
    return (
      <div data-nofriends style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: sky, display: 'grid', placeItems: 'center', color: '#fff6de', fontFamily: "'Zen Maru Gothic','M PLUS Rounded 1c',sans-serif" }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
          <b style={{ fontSize: 24 }}>{q.get('with') ? 'このダチは いないよ' : 'まだ ダチが いないよ'}</b>
          <a data-cta="to-dachi" href={ROUTES.friends} style={{ minHeight: 56, minWidth: 220, display: 'grid', placeItems: 'center', borderRadius: 28, border: '3px solid #1d1633', background: '#ffd67a', color: '#1d1633', fontWeight: 900, fontSize: 20, textDecoration: 'none' }}>ダチを ふやす</a>
        </div>
      </div>
    );
  }
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      <div ref={bdEl} data-backdrop style={{ position: 'absolute', inset: 0, background: sky }} />
      <MoonChatView
        key={`${cl.state}:${friend}:${peer?.userId ?? ''}`}
        {...(real ? { world: realWorld ?? undefined, peerId: peer.userId, onClose: () => window.location.assign(ROUTES.friends) } : {})}
        onBackdrop={onBackdrop}
        friendId={friend}
        name={real ? peer?.name : cf?.name}
        looks={looks}
        stickers={stickers}
        myPack={myPack}
        composer={q.get('composer') === 'split' ? 'split' : 'arc'}
        keyboard={q.get('kb') === '1'}
        mic={q.get('mic') === 'fake' || q.get('mic') === 'denied' || q.get('mic') === 'unsupported' ? (q.get('mic') as 'fake' | 'denied' | 'unsupported') : undefined}
        micStyle={q.get('micmode') ? parseMicStyle(q.get('micmode')) : undefined}
        micScript={q.get('mictext') ?? undefined}
        mockRecv={q.get('mockrecv') === '1'}
        mockRecvUnsend={q.get('mockrecvunsend') === '1'}
        attachFail={q.get('attachfail') === '1'}
        bagFull={q.get('bagfull') === '1'}
        firstLine={two ? 'ありがとう。でも、驚いたよ。' : motion ? 'ほら、見て！' : q.get('say') ?? undefined}
        firstMeta={two ? { v: 1, mood: 'joy', slot: 'happy', marks: [{ at: 6, slot: 'surprised' }] } : motion ? { v: 1, mood: 'joy', slot: motion } : undefined}
        firstImage={q.get('img') === '1' ? '/art/cover-moon.jpg' : undefined}
        unread={Number(q.get('unread') ?? 0) || 0}
        mouth={q.get('mouth') === 'vector'}
        effects={q.get('effects') === 'reduced' ? 'reduced' : q.get('effects') === 'normal' ? 'normal' : undefined}
        revealStyle={parseRevealStyle(q.get('reveal')) ?? undefined}
        revealSpeed={parseSpeed(q.get('speed')) ?? undefined}
        ownPreview={q.get('preview') === '1' ? true : q.get('preview') === '0' ? false : undefined}
        myFigureId={myFig}
        voice={q.get('voice') === '1' ? true : q.get('voice') === '0' ? false : undefined}
        voiceLab={q.get('voicelab') === '1'}
        chrome={real ? false : q.get('chrome') == null ? undefined : q.get('chrome') !== '0'}
        autoCutover={enter ? 1200 : 0}
        enterFrom={null}
        order={parseOrder(q.get('order'))}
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
