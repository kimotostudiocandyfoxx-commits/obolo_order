'use client';

import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { batiTalkPlace, BowlFx } from '@/components/atelier/BowlFx';
import { MicGlyph } from '@/components/dachi/HoldMic';
import { MicNotice } from '@/components/mic/MicCheck';
import { Shades } from '@/components/planetTemplate/saturn/Shades';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { useAuth } from '@/lib/auth';
import { viewsOf } from '@/lib/story/views';
import { bargeIn } from '@/lib/voice/barge';
import { BOWL_CSS, MagicButton, useBowlMaking, type BowlLine, type BowlMakingProps } from './BowlKororin';
import { talkPeople } from './BatiChat';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';

/** a line of the scene, as the chat shows it (the story's thread) */
export interface StoryChatLine {
  id: string;
  /** バティ → {bati}'s bubble; anyone else (OBOLON) speaks from off the screen, name over the bubble */
  bati: boolean;
  name: string;
  text: string;
}

const NOOP = () => undefined;
const NO_LINE: BowlLine = { name: '', text: '' };
const IDLE: BowlMakingProps = { say: NOOP, lineOf: () => NO_LINE, onWords: NOOP, onFlown: NOOP, onDone: NOOP };

/**
 * M-R395 (client 2026-12-02, D04-S004): {bati}'s chat screen from black — the same talk as {bati}'s chat (BatiFirstTalk:
 * face to face over your shoulder, {bati} before the water bowl of the Moon temple, every bubble in one column), with
 * the scene's lines as its bubbles (`lines`: the story's thread; the story's tap goes on through them, this takes no
 * touch then). With `bowl` (the 'bowl' step drawn as the chat) the first kororin is made right here: the mic at the
 * bottom (held while speaking), your kororin floats up in the chat like a hologram (as your look did on day 2), puts on
 * its sunglasses and sings your words in your own voice, then the fly buttons under it; the step's lines (retry, made,
 * flown) come as {bati}'s / OBOLON's bubbles. The making itself is the bowl's (useBowlMaking).
 */
export function StoryBatiChat({ bati, neo, image, faces, me, lines, talkingBati, bowl }: { bati: string; neo: string; image?: string; faces?: Partial<Record<string, string>>; me?: string; lines: StoryChatLine[]; /** {bati}'s line is being said now (its mouth) */ talkingBati?: boolean; bowl?: BowlMakingProps }) {
  const { me: auth } = useAuth();
  const [said, setSaid] = useState<StoryChatLine[]>([]);
  const making = useBowlMaking({
    ...(bowl ?? IDLE),
    onLine: (l) => {
      if (l) setSaid((x) => [...x, { id: `m${x.length}-${l.text}`, bati: l.bati !== false && l.name !== 'OBOLON', name: l.name, text: l.text }]);
    },
  });
  const { r, loud, phase, made, words, scope, figure, fly } = making;
  // a pointer let go anywhere stops the take (as at the bowl)
  useEffect(() => {
    if (!r.recording) return;
    const up = () => r.release();
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, [r.recording, r.release]);

  const people: TalkPerson[] = [
    ...talkPeople(bati, neo, image, faces, auth?.bati, me, auth).map((p) => (p.id === 'me' ? { ...p, views: { ...viewsOf('talk-user'), ...(auth?.lookBack ? { back: auth.lookBack } : {}) } } : p)),
    { id: 'obolon', name: 'OBOLON', look: null, color: '#cfd6ff', offstage: true },
  ];
  const all = [...lines, ...said];
  const items: TalkItem[] = all.map((l) => ({ id: l.id, who: l.bati ? 'bati' : 'obolon', name: l.name, text: l.text }));
  if (phase === 'singing' && words) items.push({ id: `sing${made}`, who: 'me', text: `♪ ${words} ♪` });
  const reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const ball = phase === 'forming' || phase === 'singing' || phase === 'ready' || phase === 'flying';
  const micOn = !!bowl && (phase === 'idle' || phase === 'flown');
  return (
    <div className={`absolute inset-0 overflow-hidden bg-[radial-gradient(130%_70%_at_50%_0%,#1d2a52_0%,#0b1027_55%,#05060f_100%)] text-amber-50 ${bowl ? 'z-[30]' : 'pointer-events-none z-[5]'}`} style={{ fontFamily: SERIF }} data-testid="story-bati-chat" data-phase={bowl ? phase : undefined}>
      <style>{BOWL_CSS}</style>
      <div className="pt-safe flex h-full min-h-0 flex-col">
        <div className="h-12 shrink-0" />
        <TalkScene
          people={people}
          items={items}
          thinking={phase === 'making' ? 'bati' : null}
          log
          framing="ots"
          listening={r.recording}
          {...batiTalkPlace()}
          placeFx={(m) => <BowlFx state={r.recording || phase === 'making' || phase === 'forming' ? 'glow' : 'idle'} at={m.at} scale={m.scale} reduced={reducedMotion} />}
          voice={{ who: talkingBati ? 'bati' : null }}
          top={40}
          bar={{ title: bati }}
          composer={
            bowl ? (
              <div className="pb-safe flex flex-col items-center gap-2 pb-5" data-testid="chat-kororin-composer">
                {phase === 'flown' && (
                  <button type="button" onClick={bowl.onDone} className="mb-1 rounded-full border border-amber-200/70 bg-amber-200/15 px-10 py-2.5 text-[15px] tracking-[0.25em] text-amber-50 shadow-[0_0_18px_rgba(255,210,130,.35)]" data-testid="bowl-next">
                    次へ
                  </button>
                )}
                {micOn && (
                  <>
                    {r.advice ? (
                      <MicNotice advice={r.advice} className="px-4 text-center text-xs text-rose-200" linkClass="ml-1 rounded-full border border-rose-200/60 px-2 py-0.5 text-[11px] font-bold text-rose-50" />
                    ) : (
                      <p className="text-[12.5px] tracking-wider text-[#dfe4ff]/85 [text-shadow:0_1px_4px_#000]" data-testid="bowl-mic-note">
                        {r.recording ? `話している… ${r.elapsed}秒` : phase === 'flown' ? 'もう一つ作るなら、押したまま話してね' : '押している間だけ、録音するよ'}
                      </p>
                    )}
                    <div className="relative">
                      {r.recording && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 rounded-full border-2 border-cyan-100/70 bg-cyan-200/10" style={{ width: 70, height: 70, transform: `translate(-50%,-50%) scale(${(1.15 + loud * 0.8).toFixed(3)})`, transition: 'transform 90ms linear' }} />}
                      <button
                        type="button"
                        data-testid="bowl-mic"
                        aria-label="押している間、録音する"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                          bargeIn({ mic: true });
                          r.press();
                        }}
                        onPointerUp={r.release}
                        onPointerCancel={r.release}
                        onContextMenu={(e) => e.preventDefault()}
                        className={`relative grid h-[70px] w-[70px] touch-none select-none place-items-center rounded-full text-[#070b24] transition ${r.recording ? 'scale-105' : ''}`}
                        style={{ background: 'radial-gradient(circle at 35% 30%,#ffffff,#d4f4ff 55%,#8fd3ff)', boxShadow: r.recording ? '0 0 0 14px rgba(150,230,255,.16),0 0 48px rgba(140,220,255,.85)' : '0 0 0 6px rgba(210,240,255,.16),0 0 32px rgba(140,210,255,.55)' }}
                      >
                        <MicGlyph className="h-[28px] w-[28px]" />
                      </button>
                    </div>
                  </>
                )}
                {phase === 'making' && (
                  <p className="text-center text-[13px] tracking-[0.2em] text-cyan-50/90 [text-shadow:0_1px_6px_#000]" data-testid="bowl-making">
                    ボイス魔法を、かけている…
                  </p>
                )}
              </div>
            ) : (
              <span className="pb-safe block" />
            )
          }
        />
      </div>
      {/* the kororin floats up in the chat like a hologram (day 2's look), sings, and flies */}
      {ball && (
        <div className="pointer-events-none absolute left-1/2 top-[27%] z-[25] h-0 w-0">
          <div
            key={`k${made}`}
            className={phase === 'flying' ? 'bk-fly absolute' : 'bk-bob absolute'}
            style={{ left: 0, top: 0, width: 150, height: 150, ['--dx' as string]: scope === 'planet' ? '130px' : scope === 'dachi' ? '-130px' : '0px', ['--dy' as string]: '-220px' } as CSSProperties}
            data-testid="bowl-ball"
          >
            <span aria-hidden className="holo-beam absolute left-[18%] right-[18%]" style={{ bottom: -80, height: 210 }} />
            <span className={`relative block h-full w-full ${phase === 'singing' ? 'bk-sing' : ''}`} style={{ transformOrigin: '50% 90%' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={figure} alt="コロリン" className="holo-pic look-arrive relative h-full w-full object-contain" />
              {(phase === 'singing' || phase === 'ready') && (
                <span className="shades-drop absolute left-[22%] right-[22%] top-[30%]" style={{ aspectRatio: '1 / 1' }}>
                  <Shades kind="round" className="h-full w-full" />
                </span>
              )}
            </span>
          </div>
        </div>
      )}
      {/* where to fly it: under the floating kororin */}
      {bowl && (phase === 'ready' || phase === 'flying') && (
        <div className="absolute inset-x-0 top-[calc(27%+92px)] z-[26] flex items-end justify-center gap-1" data-testid="bowl-fly">
          <MagicButton kind="planet" label="土星に飛ばす" onClick={() => void fly('planet')} disabled={phase !== 'ready'} />
          <MagicButton kind="dachi" label="ダチに飛ばす" onClick={() => void fly('dachi')} disabled={phase !== 'ready'} />
          <MagicButton kind="mine" label="マイレコードに飛ばす" onClick={() => void fly('mine')} disabled={phase !== 'ready'} />
        </div>
      )}
    </div>
  );
}
