'use client';

import type { SaturnPostView, WorkScope } from '@obolo/shared';
import { useEffect, useRef, useState } from 'react';
import { Hologram, TemplePlate } from '@/components/look/LookSteps';
import { MicGlyph } from '@/components/dachi/HoldMic';
import { MicNotice } from '@/components/mic/MicCheck';
import { Shades } from '@/components/planetTemplate/saturn/Shades';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useHoldRecorder } from '@/lib/dachi/useHoldRecorder';
import { ownFigure } from '@/lib/planetTemplate/people';
import { SAMPLE_OWN_FIGURE } from '@/lib/planetTemplate/sample';
import { singKororin } from '@/lib/saturn/sing';
import { bargeIn } from '@/lib/voice/barge';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
/** the longest take at the bowl (a kororin is a short word or two) */
const BOWL_MAX_SEC = 30;

export type BowlPhase = 'idle' | 'making' | 'singing' | 'ready' | 'flying' | 'flown';
/** what the step says at each moment (the script's lines, kept in the 'bowl' step) */
export type BowlSay = 'retry' | 'sing' | 'made' | 'planet' | 'mine';
export interface BowlLine {
  name: string;
  text: string;
  face?: string;
}

/**
 * The fly buttons of the bowl (M-R366: 「このアプリに合った、魔法の光の形」): two orbs of light with a turning rune ring —
 * Saturn's gold with its ring, マイレコード's moonlight blue with a record — their names under them. No 〔ダチに飛ばす〕 on
 * day 3 (no dachi yet).
 */
function MagicButton({ label, kind, onClick, disabled }: { label: string; kind: 'planet' | 'mine'; onClick: () => void; disabled?: boolean }) {
  const gold = kind === 'planet';
  const glow = gold ? 'rgba(255,206,120,.85)' : 'rgba(150,200,255,.85)';
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="group flex w-[128px] flex-col items-center gap-1.5 disabled:opacity-40" data-testid={`bowl-fly-${kind}`}>
      <span
        className="magic-btn relative grid h-[76px] w-[76px] place-items-center rounded-full transition group-active:scale-95"
        style={{ ['--glow' as string]: glow, background: gold ? 'radial-gradient(circle at 40% 35%, #fff6da, #f2c56c 45%, #8a5a1c 100%)' : 'radial-gradient(circle at 40% 35%, #f3f8ff, #9cc3ff 45%, #2c3f8c 100%)' }}
      >
        {/* the rune ring */}
        <svg viewBox="0 0 100 100" className="magic-ring pointer-events-none absolute -inset-[9px] h-[94px] w-[94px]" aria-hidden>
          <circle cx="50" cy="50" r="46" fill="none" stroke={gold ? '#ffe3a8' : '#cfe2ff'} strokeWidth="1" strokeDasharray="2 5" opacity=".9" />
          <circle cx="50" cy="50" r="41" fill="none" stroke={gold ? '#ffe3a8' : '#cfe2ff'} strokeWidth=".6" opacity=".6" />
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2;
            return <circle key={k} cx={50 + Math.cos(a) * 46} cy={50 + Math.sin(a) * 46} r="1.8" fill={gold ? '#fff1cc' : '#e6f0ff'} />;
          })}
        </svg>
        {gold ? (
          <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden>
            <circle cx="20" cy="20" r="9" fill="#fff4d6" />
            <ellipse cx="20" cy="21" rx="17" ry="5.2" fill="none" stroke="#5a3608" strokeWidth="2.2" transform="rotate(-16 20 21)" />
          </svg>
        ) : (
          <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden>
            <circle cx="20" cy="20" r="15" fill="#18204e" />
            <circle cx="20" cy="20" r="11" fill="none" stroke="#7d93d8" strokeWidth=".8" />
            <circle cx="20" cy="20" r="7.5" fill="none" stroke="#7d93d8" strokeWidth=".8" />
            <circle cx="20" cy="20" r="3.2" fill="#e8efff" />
          </svg>
        )}
      </span>
      <span className="whitespace-nowrap text-[13px] tracking-[0.12em] text-[#fbf3dc] [text-shadow:0_0_10px_rgba(0,0,0,.9)]" style={{ fontFamily: SERIF }}>
        {label}
      </span>
    </button>
  );
}

/**
 * D04-S004 (M-R366): the first kororin at the Moon temple's water bowl. {bati} on the bowl's rim; hold the mic and say
 * anything. The words (POST /voice/dictate) and the take itself (POST /media/voice) make the kororin for real
 * (POST /saturn/posts, kept for {neo} — Bluena's Saturn shelf); it rises over the water like the look's hologram
 * (LookSteps' Hologram), its sunglasses drop and it sings the words in {neo}'s own voice (lib/saturn/sing). Then the two
 * magic-light buttons fly it for real (POST /saturn/posts/:id/publish, scope planet / mine) and it fades away upwards.
 * Nothing heard → {bati}'s 「もう一回」. `test` (the review page on a real account): nothing is written.
 */
export function BowlKororin({
  bati,
  test = false,
  say,
  lineOf,
  intro,
  onWords,
  onFlown,
  onDone,
}: {
  bati?: string;
  test?: boolean;
  /** the step's line for that moment: its voice (the story's LineVoice) */
  say: (which: BowlSay) => void;
  /** …and its bubble, shown at the top (the one bubble of the bowl, as the look's panel) */
  lineOf: (which: BowlSay) => BowlLine;
  /** the bubble on arrival (the line said just before: {bati}「…話してみて！」) */
  intro?: BowlLine;
  /** the words heard (the story keeps them: kororinWords) */
  onWords: (text: string) => void;
  onFlown: (scope: Extract<WorkScope, 'planet' | 'mine'>) => void;
  onDone: () => void;
}) {
  const { me } = useAuth();
  const r = useHoldRecorder(BOWL_MAX_SEC, 'kororin');
  const loud = r.recording ? Math.min(1, r.level * 1.5) : 0;
  const [phase, setPhase] = useState<BowlPhase>('idle');
  const [made, setMade] = useState(0);
  const [words, setWords] = useState('');
  const post = useRef<SaturnPostView | null>(null);
  const song = useRef<HTMLAudioElement | null>(null);
  const [bubble, setBubble] = useState<BowlLine | null>(intro ?? null);
  const sayNow = (which: BowlSay) => {
    say(which);
    if (which !== 'sing') setBubble(lineOf(which));
  };
  const sayRef = useRef(sayNow);
  sayRef.current = sayNow;
  const figure = ownFigure(me?.planetFigures, 'saturn') ?? SAMPLE_OWN_FIGURE('saturn');

  // a pointer let go anywhere also stops the take
  useEffect(() => {
    if (!r.recording) return;
    const up = () => r.release();
    window.addEventListener('pointerup', up);
    window.addEventListener('blur', up);
    return () => {
      window.removeEventListener('pointerup', up);
      window.removeEventListener('blur', up);
    };
  }, [r.recording, r.release]);
  useEffect(() => () => song.current?.pause(), []);

  const retry = () => {
    setPhase('idle');
    sayRef.current('retry');
  };
  useEffect(() => {
    if (r.tooShort) retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.tooShort]);

  // a take: its words, the kororin made, risen and singing
  const take = r.take;
  useEffect(() => {
    if (!take || phase !== 'idle') return;
    const blob = take.blob;
    const seconds = take.seconds;
    r.discard();
    setPhase('making');
    void (async () => {
      const api = getApi();
      const heard = (await api.dictate(blob).catch(() => ({ text: '' }))).text.trim();
      if (!heard) return retry();
      const text = heard.slice(0, 140);
      try {
        if (!(test && api.mode === 'live')) {
          const media = await api.uploadVoice(blob);
          post.current = await api.createSaturnPost({ text, voiceMediaId: media.id, voiceDurationSec: Math.round(seconds * 10) / 10, room: true });
        } else post.current = null;
      } catch {
        // the words were heard: the kororin rises and sings all the same (a bad line, or the review page without an
        // account) — it is just not kept, and flying it is then the story's only
        post.current = null;
      }
      setWords(text);
      onWords(text);
      setMade((n) => n + 1);
      setPhase('singing');
      sayRef.current('sing');
      // the kororin sings the words in {neo}'s own voice (the take itself, as a song); a take with no syllables in it:
      // the take as it is
      let url: string | null = null;
      try {
        url = URL.createObjectURL(await singKororin(blob, text));
      } catch {
        url = URL.createObjectURL(blob);
      }
      const a = new Audio(url);
      song.current = a;
      const done = () => {
        setPhase((p) => (p === 'singing' ? 'ready' : p));
        sayRef.current('made');
      };
      a.onended = done;
      a.onerror = done;
      a.play().catch(() => setTimeout(done, 1800));
      // never stuck: a song longer than the take allows has ended by now
      setTimeout(() => (a.paused || a.ended) && done(), (seconds + 6) * 1000);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take]);

  const fly = async (scope: 'planet' | 'mine') => {
    if (phase !== 'ready') return;
    song.current?.pause();
    setPhase('flying');
    try {
      const api = getApi();
      if (post.current && !(test && api.mode === 'live')) await api.publishSaturnPost(post.current.id, scope);
    } catch {
      // kept for {neo} all the same (Bluena's Saturn shelf flies it later)
    }
    setTimeout(() => {
      setPhase('flown');
      onFlown(scope);
      sayRef.current(scope);
    }, 1300);
  };

  const holo = phase === 'singing' || phase === 'ready' || phase === 'flying';
  const micOn = phase === 'idle' || phase === 'flown';
  return (
    <div className="absolute inset-0 z-[30]" data-testid="bowl-kororin" data-phase={phase}>
      {bubble && (
        <div className="pt-safe absolute inset-x-0 top-[6.5rem] z-[45] px-4" style={{ fontFamily: SERIF }}>
          <div className="mx-auto flex max-w-sm items-start gap-2" data-testid="bowl-bubble">
            {bubble.face && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={bubble.face} alt={bubble.name} className="h-10 w-10 shrink-0 rounded-full border border-amber-200/40 bg-black/50 object-contain p-0.5" />
            )}
            <p key={bubble.text} className="min-w-0 flex-1 animate-[fadeIn_0.5s_ease-out] rounded-2xl rounded-tl-sm bg-black/55 px-3.5 py-2.5 text-[15px] leading-relaxed text-amber-50 backdrop-blur-sm [text-shadow:0_1px_3px_rgba(0,0,0,0.8)]">
              <span className="mr-1 text-[12px] text-amber-200/80">{bubble.name}</span>
              {bubble.text}
            </p>
          </div>
        </div>
      )}
      <TemplePlate>
        {(bowl) => {
          const picBottom = bowl.y - bowl.w * 0.05;
          const picH = Math.min(bowl.w * 0.95, 190);
          return (
            <>
              {/* {bati} on the bowl's rim */}
              {bati && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={bati} alt="" className="pointer-events-none absolute z-[6] object-contain drop-shadow-[0_6px_10px_rgba(0,0,0,.5)]" style={{ left: bowl.x + bowl.w * 0.3, top: bowl.y - bowl.w * 0.46, width: bowl.w * 0.5, height: bowl.w * 0.5 }} />
              )}
              {holo && (
                <div key={made} className={phase === 'flying' ? 'kororin-away' : 'kororin-rise'} style={{ position: 'absolute', inset: 0 }}>
                  <Hologram picture={figure} x={bowl.x} bottom={bowl.H - picBottom} height={picH} beam={bowl.w * 0.1} width={bowl.w} casting={false}>
                    {phase !== 'flying' && (phase === 'singing' || phase === 'ready') && (
                      <span className="shades-drop absolute left-[22%] right-[22%] top-[30%]" style={{ aspectRatio: '1 / 1' }}>
                        <Shades kind="round" className="h-full w-full" />
                      </span>
                    )}
                  </Hologram>
                </div>
              )}
              {phase === 'singing' && words && (
                <p className="absolute inset-x-6 z-[8] text-center text-[16px] leading-relaxed text-[#fff6dc] [text-shadow:0_0_12px_rgba(120,220,255,.9),0_1px_3px_#000]" style={{ top: Math.max(96, picBottom - picH - 56), fontFamily: SERIF }} data-testid="bowl-words">
                  ♪{words}♪
                </p>
              )}
              {phase === 'making' && <span className="holo-pool absolute z-[5] rounded-[50%]" style={{ left: bowl.x - bowl.w * 0.5, top: bowl.y - bowl.w * 0.14, width: bowl.w, height: bowl.w * 0.28, filter: 'blur(5px) brightness(1.6)' }} />}
              {/* the fly buttons under the kororin */}
              {(phase === 'ready' || phase === 'flying') && (
                <div className="absolute inset-x-0 z-[12] flex justify-center gap-6" style={{ top: bowl.y + bowl.w * 0.2 }} data-testid="bowl-fly">
                  <MagicButton kind="planet" label="土星に飛ばす" onClick={() => void fly('planet')} disabled={phase !== 'ready'} />
                  <MagicButton kind="mine" label="マイレコードに飛ばす" onClick={() => void fly('mine')} disabled={phase !== 'ready'} />
                </div>
              )}
            </>
          );
        }}
      </TemplePlate>
      {/* the mic: held while speaking (押している間だけ録音) */}
      {micOn && (
        <div className="pb-safe absolute inset-x-0 bottom-6 z-[40] flex flex-col items-center gap-2">
          {r.advice ? (
            <MicNotice advice={r.advice} className="px-4 text-center text-xs text-rose-200" linkClass="ml-1 rounded-full border border-rose-200/60 px-2 py-0.5 text-[11px] font-bold text-rose-50" />
          ) : (
            <p className="text-[12px] tracking-wider text-[#dfe4ff]/80 [text-shadow:0_1px_4px_#000]" style={{ fontFamily: SERIF }} data-testid="bowl-mic-note">
              {r.recording ? `録音中… ${r.elapsed}秒` : r.asked ? 'もう一度、押したまま話してね' : '押している間だけ、録音されます'}
            </p>
          )}
          <div className="relative flex items-center gap-5">
            {r.recording && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 h-[78px] w-[78px] rounded-full border-2 border-cyan-100/70 bg-cyan-200/10" style={{ transform: `translate(-50%,-50%) scale(${(1.15 + loud * 0.8).toFixed(3)})`, transition: 'transform 90ms linear' }} />}
            <button
              type="button"
              data-testid="bowl-mic"
              aria-label="押している間、録音"
              onPointerDown={(e) => {
                e.preventDefault();
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                bargeIn({ mic: true });
                if (phase === 'flown') setPhase('idle');
                r.press();
              }}
              onPointerUp={r.release}
              onPointerCancel={r.release}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative grid h-[78px] w-[78px] touch-none select-none place-items-center rounded-full text-[#070b24] transition ${r.recording ? 'scale-105' : ''}`}
              style={{ background: 'radial-gradient(circle at 35% 30%,#ffffff,#d4f4ff 55%,#8fd3ff)', boxShadow: r.recording ? '0 0 0 14px rgba(150,230,255,.16),0 0 48px rgba(140,220,255,.85)' : '0 0 0 6px rgba(210,240,255,.16),0 0 32px rgba(140,210,255,.55)' }}
            >
              <MicGlyph className="h-[30px] w-[30px]" />
            </button>
          </div>
          {phase === 'flown' && (
            <button type="button" onClick={onDone} className="mt-1 rounded-full border border-amber-200/70 bg-amber-200/15 px-8 py-2 text-[14px] tracking-[0.2em] text-amber-50 shadow-[0_0_18px_rgba(255,210,130,.3)]" style={{ fontFamily: SERIF }} data-testid="bowl-next">
              次へ
            </button>
          )}
        </div>
      )}
    </div>
  );
}
