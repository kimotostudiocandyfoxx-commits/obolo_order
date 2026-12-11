'use client';

import type { SaturnPostView, WorkScope } from '@obolo/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { TemplePlate } from '@/components/look/LookSteps';
import { MicGlyph } from '@/components/dachi/HoldMic';
import { MicNotice } from '@/components/mic/MicCheck';
import { Shades } from '@/components/planetTemplate/saturn/Shades';
import { getApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useHoldRecorder } from '@/lib/dachi/useHoldRecorder';
import { ownFigure } from '@/lib/planetTemplate/people';
import { singKororin } from '@/lib/saturn/sing';
import { bargeIn } from '@/lib/voice/barge';

const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
/** the longest take at the bowl (a kororin is a short word or two) */
const BOWL_MAX_SEC = 30;
/** the heard words sink into the water, the water flashes and the kororin comes up out of it (ms) */
const FORM_MS = 1900;

/**
 * idle: waiting for words · making: the words heard into the water (being read) · forming: they sink in and the kororin
 * comes up out of the water · singing · ready: 〔飛ばす〕 · flying · flown
 */
/** closed: made, waiting for a tap to open it (client 2026-12-03, {bati}'s chat: 〔タップしてみよう〕 → your mini comes out and says it) */
export type BowlPhase = 'idle' | 'making' | 'forming' | 'closed' | 'singing' | 'ready' | 'flying' | 'flown';
/** what the step says at each moment (the script's lines, kept in the 'bowl' step) */
/** M-R386: 'dachi' to the one dachi (the inviter), 'dachis' when several dachi were chosen */
export type BowlSay = 'retry' | 'sing' | 'praise' | 'made' | 'planet' | 'mine' | 'dachi' | 'dachis';
export interface BowlLine {
  name: string;
  text: string;
  face?: string;
  /** {bati}'s line: said from beside the bowl (a speech balloon over {bati}); anyone else's (OBOLON): over the scene */
  bati?: boolean;
}

/** the three moments of the making, named at the top (client 2026-12-01: 「コロリンを作って飛ばす感じに」, not a chat) */
const STAGES = ['水に話す', 'コロリンが生まれる', '飛ばす'] as const;
const stageOf = (p: BowlPhase): number => (p === 'idle' ? 0 : p === 'making' || p === 'forming' || p === 'singing' ? 1 : p === 'flown' ? 3 : 2);

export const BOWL_CSS = `
@keyframes bk-stream{0%{opacity:0;transform:translate(var(--fx),var(--fy)) scale(1)}15%{opacity:1}85%{opacity:.9}100%{opacity:0;transform:translate(0,0) scale(.4)}}
@keyframes bk-ripple{0%{opacity:.9;transform:translate(-50%,-50%) scale(.2)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.15)}}
@keyframes bk-sink{0%{opacity:0;transform:translate(-50%,-30px) scale(1.1)}18%{opacity:1;transform:translate(-50%,0) scale(1)}55%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,var(--sink)) scale(.25)}}
@keyframes bk-flash{0%,45%{opacity:0;transform:translate(-50%,-50%) scale(.5)}62%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.3)}}
@keyframes bk-emerge{0%,50%{opacity:0;transform:translate(-50%,calc(-50% + var(--up))) scale(.12);filter:brightness(2.6) blur(6px)}62%{opacity:1}100%{opacity:1;transform:translate(-50%,-50%) scale(1);filter:none}}
@keyframes bk-bob{0%,100%{transform:translate(-50%,-50%)}50%{transform:translate(-50%,calc(-50% - 7px))}}
@keyframes bk-sing{0%,100%{transform:scale(1,1)}50%{transform:scale(1.05,.95)}}
@keyframes bk-beam{0%,100%{opacity:.55}50%{opacity:.95}}
@keyframes bk-fly{0%{opacity:1;transform:translate(-50%,-50%) scale(1);filter:none}20%{transform:translate(-50%,calc(-50% + 14px)) scale(1.06)}100%{opacity:.2;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.1);filter:brightness(2.4)}}
@keyframes bk-trail{0%{opacity:0}30%{opacity:.9}100%{opacity:0}}
@keyframes bk-land{0%{transform:translate(-50%,-50%) scale(.6);opacity:0}30%{opacity:1}100%{transform:translate(-50%,-50%) scale(2.4);opacity:0}}
@keyframes bk-dest{0%{opacity:0;transform:translate(-50%,-50%) scale(.6)}100%{opacity:1;transform:translate(-50%,-50%) scale(1)}}
@keyframes bk-talk{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
@keyframes bk-dots{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes bk-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.bk-stream{animation:bk-stream 1.5s ease-in infinite both}
.bk-ripple{animation:bk-ripple 1.8s ease-out infinite both}
.bk-sink{animation:bk-sink 1.25s cubic-bezier(.4,0,.7,1) both}
.bk-flash{animation:bk-flash ${FORM_MS}ms ease-out both}
.bk-emerge{animation:bk-emerge ${FORM_MS}ms cubic-bezier(.2,.8,.2,1) both}
.bk-bob{animation:bk-bob 2.8s ease-in-out infinite}
.bk-sing{animation:bk-sing .48s ease-in-out infinite}
.bk-beam{animation:bk-beam 2.2s ease-in-out infinite}
.bk-fly{animation:bk-fly 1.3s cubic-bezier(.5,0,.75,.4) forwards}
.bk-trail{animation:bk-trail 1.3s ease-out forwards}
.bk-land{animation:bk-land 1s ease-out .2s both}
.bk-dest{animation:bk-dest .5s ease-out both}
.bk-talk{animation:bk-talk .5s ease-in-out infinite}
.bk-dots{animation:bk-dots 1s ease-in-out infinite both}
.bk-in{animation:bk-in .45s ease-out both}
@media (prefers-reduced-motion: reduce){.bk-stream,.bk-ripple,.bk-bob,.bk-sing,.bk-beam,.bk-talk,.bk-dots{animation:none}}
`;

function SaturnGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <circle cx="20" cy="20" r="9" fill="#fff4d6" />
      <ellipse cx="20" cy="21" rx="17" ry="5.2" fill="none" stroke="#f2c56c" strokeWidth="2.2" transform="rotate(-16 20 21)" />
    </svg>
  );
}

function RecordGlyph({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <circle cx="20" cy="20" r="15" fill="#18204e" stroke="#9cc3ff" strokeWidth="1.2" />
      <circle cx="20" cy="20" r="10" fill="none" stroke="#7d93d8" strokeWidth=".8" />
      <circle cx="20" cy="20" r="3.2" fill="#e8efff" />
    </svg>
  );
}

export type FlyTo = Extract<WorkScope, 'planet' | 'dachi' | 'mine'>;

/** each fly button's orb: its light, its rune ring, its gradient */
const ORB: Record<FlyTo, { glow: string; ring: string; dot: string; bg: string }> = {
  planet: { glow: 'rgba(255,206,120,.85)', ring: '#ffe3a8', dot: '#fff1cc', bg: 'radial-gradient(circle at 40% 35%, #fff6da, #f2c56c 45%, #8a5a1c 100%)' },
  dachi: { glow: 'rgba(255,170,210,.85)', ring: '#ffd3e6', dot: '#ffe8f2', bg: 'radial-gradient(circle at 40% 35%, #fff0f6, #f59cc4 45%, #8a2c5a 100%)' },
  mine: { glow: 'rgba(150,200,255,.85)', ring: '#cfe2ff', dot: '#e6f0ff', bg: 'radial-gradient(circle at 40% 35%, #f3f8ff, #9cc3ff 45%, #2c3f8c 100%)' },
};

function DachiGlyph({ size, dark = false }: { size: number; dark?: boolean }) {
  const c = dark ? '#5a1838' : '#ffd3e6';
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <circle cx="14" cy="15" r="5" fill={c} />
      <circle cx="26" cy="15" r="5" fill={c} />
      <path d="M5 31c1-6 5-9 9-9s8 3 9 9zM17 31c1-6 5-9 9-9s8 3 9 9z" fill={c} />
    </svg>
  );
}

/**
 * The fly buttons of the bowl (M-R366: 「このアプリに合った、魔法の光の形」): orbs of light with a turning rune ring —
 * Saturn's gold with its ring (the first choice, a little bigger), the dachi's rose (M-R386: the member always has a dachi
 * now, the inviter met on day 2), マイレコード's moonlight blue with a record — their names under them.
 */
export function MagicButton({ label, kind, onClick, disabled }: { label: string; kind: FlyTo; onClick: () => void; disabled?: boolean }) {
  const o = ORB[kind];
  const size = kind === 'planet' ? 76 : 60;
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="group flex w-[112px] flex-col items-center gap-1.5 disabled:opacity-40" data-testid={`bowl-fly-${kind}`}>
      <span className="magic-btn relative grid place-items-center rounded-full transition group-active:scale-95" style={{ ['--glow' as string]: o.glow, width: size, height: size, background: o.bg }}>
        {/* the rune ring */}
        <svg viewBox="0 0 100 100" className="magic-ring pointer-events-none absolute" style={{ inset: -9, width: size + 18, height: size + 18 }} aria-hidden>
          <circle cx="50" cy="50" r="46" fill="none" stroke={o.ring} strokeWidth="1" strokeDasharray="2 5" opacity=".9" />
          <circle cx="50" cy="50" r="41" fill="none" stroke={o.ring} strokeWidth=".6" opacity=".6" />
          {Array.from({ length: 8 }, (_, k) => {
            const a = (k / 8) * Math.PI * 2;
            return <circle key={k} cx={50 + Math.cos(a) * 46} cy={50 + Math.sin(a) * 46} r="1.8" fill={o.dot} />;
          })}
        </svg>
        {kind === 'planet' ? (
          <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden>
            <circle cx="20" cy="20" r="9" fill="#fff4d6" />
            <ellipse cx="20" cy="21" rx="17" ry="5.2" fill="none" stroke="#5a3608" strokeWidth="2.2" transform="rotate(-16 20 21)" />
          </svg>
        ) : kind === 'dachi' ? (
          <DachiGlyph size={30} dark />
        ) : (
          <svg viewBox="0 0 40 40" className="h-7 w-7" aria-hidden>
            <circle cx="20" cy="20" r="15" fill="#18204e" />
            <circle cx="20" cy="20" r="11" fill="none" stroke="#7d93d8" strokeWidth=".8" />
            <circle cx="20" cy="20" r="7.5" fill="none" stroke="#7d93d8" strokeWidth=".8" />
            <circle cx="20" cy="20" r="3.2" fill="#e8efff" />
          </svg>
        )}
      </span>
      <span className={`whitespace-nowrap text-[#fbf3dc] [text-shadow:0_0_10px_rgba(0,0,0,.9)] ${kind === 'planet' ? 'text-[13.5px] tracking-[0.1em]' : 'text-[11.5px] tracking-[0.04em] opacity-90'}`} style={{ fontFamily: SERIF }}>
        {label}
      </span>
    </button>
  );
}

/** what the making needs from the story (the 'bowl' step's lines and what is done with the kororin) */
/** the first kororin flies by itself this long after it has sung (client 2026-12-03) */
const AUTO_FLY_MS = 1800;
/** M-R497: {bati}'s praise after the first kororin's song is up this long before 「コロリン、土星に、飛ばすよ！」 */
const PRAISE_MS = 2600;

export interface BowlMakingProps {
  test?: boolean;
  /** the step's line for that moment: its voice (the story's LineVoice) */
  say: (which: BowlSay) => void;
  /** …and its words */
  lineOf: (which: BowlSay) => BowlLine;
  /** the words heard (the story keeps them: kororinWords) */
  onWords: (text: string) => void;
  /** M-R386: several dachi were chosen (〔ダチに飛ばす〕 sends to them all: OBOLON's 「ダチのもとへ」) */
  manyDachi?: boolean;
  onFlown: (scope: FlyTo) => void;
  onDone: () => void;
  /**
   * client 2026-12-03: the very first kororin flies to Saturn by itself — no 〔ダチに飛ばす〕〔土星に飛ばす〕〔マイレコードに
   * 飛ばす〕 yet; the choice comes from the second one on
   */
  autoFirst?: boolean;
  /**
   * review pass 1 (script a1c383a6 D04-S004, M-R456): with autoFirst, what comes between the first kororin's song and its
   * flight — the voice seed. {bati}'s 「コロリン、土星に、飛ばすよ！」 (`made`) and the flight wait for it to resolve.
   */
  beforeFirstFly?: () => Promise<void>;
  /**
   * M-R497 (D04-S004, client 2026-12-11): with autoFirst, {bati}'s praise (`praise`: 「{food}への愛、伝わってきた！」) is said
   * after the first kororin's song, before `made` and the flight
   */
  praise?: boolean;
  /** M-R497: small examples under the mic until the first kororin is made (the chat's composer) */
  example?: string;
}

/**
 * The first kororin's making (D04-S004), apart from how it is drawn — the water bowl (BowlKororin) or, since M-R395,
 * {bati}'s chat screen (StoryBatiChat): hold the mic, the words heard (POST /voice/dictate), the take kept as a real
 * kororin meanwhile (POST /media/voice → POST /saturn/posts, room-only), the kororin sings the words in your own voice
 * (lib/saturn/sing), and a fly button flies it for real (POST /saturn/posts/:id/publish). `onLine`: the line of the
 * moment to show (null: none now).
 */
export function useBowlMaking({ test = false, manyDachi = false, autoFirst = false, tapToOpen = false, praise = false, say, lineOf, onWords, onFlown, onLine, beforeFirstFly }: Omit<BowlMakingProps, 'onDone'> & { onLine: (l: BowlLine | null) => void; /** made → 'closed' until open() (the chat's 〔タップしてみよう〕) */ tapToOpen?: boolean }) {
  const setBubble = onLine;
  const { me } = useAuth();
  const r = useHoldRecorder(BOWL_MAX_SEC, 'kororin');
  const loud = r.recording ? Math.min(1, r.level * 1.5) : 0;
  const [phase, setPhase] = useState<BowlPhase>('idle');
  const [made, setMade] = useState(0);
  const madeRef = useRef(0);
  madeRef.current = made;
  const gateRef = useRef(beforeFirstFly);
  gateRef.current = beforeFirstFly;
  const [words, setWords] = useState('');
  const [scope, setScope] = useState<FlyTo>('planet');
  const post = useRef<Promise<SaturnPostView | null> | null>(null);
  /** the closed kororin's song, started by open() */
  const opener = useRef<(() => void) | null>(null);
  const song = useRef<HTMLAudioElement | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const later = (f: () => void, ms: number) => timers.current.push(setTimeout(f, ms));
  const sayNow = (which: BowlSay) => {
    say(which);
    if (which !== 'sing') setBubble(lineOf(which));
  };
  const sayRef = useRef(sayNow);
  sayRef.current = sayNow;
  // client 2026-12-04: their own Saturn ball, else their own look (chibi / standing) — never the sample person's ball
  const figure = ownFigure(me?.planetFigures, 'saturn') ?? me?.lookChibi ?? me?.lookStandee ?? null;

  // client 2026-12-03: the mic is tapped on and tapped off (as every other mic); leaving the app still stops the take
  useEffect(() => {
    if (!r.recording) return;
    const up = () => r.release();
    window.addEventListener('blur', up);
    return () => window.removeEventListener('blur', up);
  }, [r.recording, r.release]);
  useEffect(
    () => () => {
      song.current?.pause();
      for (const t of timers.current) clearTimeout(t);
    },
    [],
  );

  const retry = () => {
    setPhase('idle');
    sayRef.current('retry');
  };
  useEffect(() => {
    if (r.tooShort) retry();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.tooShort]);

  // a take: its words into the water, the kororin up out of it, singing
  const take = r.take;
  useEffect(() => {
    if (!take || (phase !== 'idle' && phase !== 'flown')) return;
    const blob = take.blob;
    const seconds = take.seconds;
    r.discard();
    setPhase('making');
    setBubble(null);
    void (async () => {
      const api = getApi();
      const heard = (await api.dictate(blob).catch(() => ({ text: '' }))).text.trim();
      if (!heard) return retry();
      const text = heard.slice(0, 140);
      // kept as a real kororin meanwhile (the review page on a real account: nothing written); a bad line or no account:
      // it rises and sings all the same, it is just not kept — flying it is then the story's only
      post.current =
        test && api.mode === 'live'
          ? Promise.resolve(null)
          : api
              .uploadVoice(blob)
              .then((media) => api.createSaturnPost({ text, voiceMediaId: media.id, voiceDurationSec: Math.round(seconds * 10) / 10, room: true }))
              .catch(() => null);
      // the song is made on the phone while the words sink in (a take with no syllables in it: the take as it is)
      const sung = singKororin(blob, text)
        .then((b) => URL.createObjectURL(b))
        .catch(() => URL.createObjectURL(blob));
      setWords(text);
      onWords(text);
      setMade((n) => n + 1);
      setPhase('forming');
      const sing = () =>
        void sung.then((url) => {
          setPhase('singing');
          sayRef.current('sing');
          const a = new Audio(url);
          song.current = a;
          let over = false;
          const done = () => {
            if (over) return;
            over = true;
            setPhase((p) => (p === 'singing' ? 'ready' : p));
            // the first one with a gate: 「飛ばすよ！」 is said once the gate opens
            if (autoFirst && madeRef.current <= 1 && gateRef.current) return;
            // M-R497: the first one's praise, then 「飛ばすよ！」
            if (autoFirst && madeRef.current <= 1 && praise) {
              sayRef.current('praise');
              later(() => sayRef.current('made'), PRAISE_MS);
              return;
            }
            sayRef.current('made');
          };
          a.onended = done;
          a.onerror = done;
          a.play().catch(() => later(done, 1800));
          // never stuck: a song longer than the take allows has ended by now
          later(() => (a.paused || a.ended) && done(), (seconds + 6) * 1000);
        });
      later(() => {
        if (!tapToOpen) return sing();
        opener.current = sing;
        setPhase('closed');
      }, FORM_MS);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take]);

  const fly = async (to: FlyTo) => {
    if (phase !== 'ready') return;
    song.current?.pause();
    setScope(to);
    setPhase('flying');
    setBubble(null);
    try {
      const api = getApi();
      const p = await post.current;
      if (p && !(test && api.mode === 'live')) await api.publishSaturnPost(p.id, to);
    } catch {
      // kept for {neo} all the same (Bluena's Saturn shelf flies it later)
    }
    later(() => {
      setPhase('flown');
      onFlown(to);
      sayRef.current(to === 'dachi' && manyDachi ? 'dachis' : to);
    }, 1300);
  };
  // the first one: no choice — once it has sung (and {bati}'s 「できた！」 is said), it flies to Saturn by itself
  const choose = !(autoFirst && made <= 1);
  const flyRef = useRef(fly);
  flyRef.current = fly;
  useEffect(() => {
    if (choose || phase !== 'ready') return;
    const gate = gateRef.current;
    if (!gate) {
      const t = setTimeout(() => void flyRef.current('planet'), (praise ? PRAISE_MS : 0) + AUTO_FLY_MS);
      return () => clearTimeout(t);
    }
    let live = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    void gate()
      .catch(() => undefined)
      .then(() => {
        if (!live) return;
        sayRef.current('made');
        t = setTimeout(() => void flyRef.current('planet'), AUTO_FLY_MS);
      });
    return () => {
      live = false;
      if (t) clearTimeout(t);
    };
  }, [choose, phase, praise]);

  /** a tap on the closed kororin: it opens, your mini comes out and says the words (in your voice, as the song) */
  const open = () => {
    if (phase !== 'closed' || !opener.current) return;
    const go = opener.current;
    opener.current = null;
    go();
  };
  return { r, loud, phase, made, words, scope, figure, fly, choose, open };
}

/**
 * D04-S004 (M-R366; client 2026-12-01 「コロリンを作って飛ばす感じに」): the first kororin at the Moon temple's water bowl —
 * a making, not a chat. {bati} stands on the floor beside the bowl and says the script's lines in a balloon over its head;
 * the three moments are named at the top (水に話す → コロリンが生まれる → 飛ばす). Hold the mic and speak: the voice streams
 * into the water as light. The words (POST /voice/dictate) float over the water and sink into it, the water flashes and the
 * kororin (your Saturn ball) comes up out of it, puts on its sunglasses and sings the words in your own voice
 * (lib/saturn/sing). The take (POST /media/voice) is kept as a real kororin meanwhile (POST /saturn/posts, room-only).
 * 〔土星に飛ばす〕 (or 〔ダチに飛ばす〕, M-R386, or マイレコード) flies it for real (POST /saturn/posts/:id/publish, scope planet / dachi / mine) — it shoots off to the planet (the dachi, the record) at the top.
 * Nothing heard → {bati}'s 「もう一回」. `test` (the review page on a real account): nothing is written.
 * The lines' voices are the story's own (StoryPlayer's LineVoice, `say`): this component plays no line itself.
 */
export function BowlKororin({
  bati,
  test = false,
  talking = false,
  voiceLoading = false,
  manyDachi = false,
  autoFirst = false,
  say,
  lineOf,
  intro,
  praise,
  onWords,
  onFlown,
  onDone,
}: BowlMakingProps & {
  bati?: string;
  /** the story's voice is speaking a line now / is being made (StoryPlayer's LineVoice) */
  talking?: boolean;
  voiceLoading?: boolean;
  /** the balloon on arrival (the line said just before: {bati}「…話してみて！」) */
  intro?: BowlLine;
}) {
  const [bubble, setBubble] = useState<BowlLine | null>(intro ?? null);
  const { r, loud, phase, made, words, scope, figure, fly, choose } = useBowlMaking({ test, manyDachi, autoFirst, praise, say, lineOf, onWords, onFlown, onLine: setBubble });
  const stage = stageOf(phase);
  const ball = phase === 'forming' || phase === 'singing' || phase === 'ready' || phase === 'flying';
  const micOn = phase === 'idle' || phase === 'flown';
  const streaming = r.recording || phase === 'making';
  return (
    <div className="absolute inset-0 z-[30]" data-testid="bowl-kororin" data-phase={phase}>
      <style>{BOWL_CSS}</style>
      {/* the making's three moments (not a chat: what is being done, where we are in it) */}
      <div className="pt-safe pointer-events-none absolute inset-x-0 top-[5.6rem] z-[45] flex flex-col items-center gap-1.5 px-4" style={{ fontFamily: SERIF }} data-testid="bowl-stages" data-stage={stage}>
        <p className="text-[12px] tracking-[0.42em] text-amber-100/85 [text-shadow:0_1px_6px_#000]">はじめての コロリンづくり</p>
        <ol className="flex items-center gap-1">
          {STAGES.map((s, k) => (
            <li key={s} className="flex items-center gap-1">
              {k > 0 && <span aria-hidden className={`h-px w-3 ${k <= stage ? 'bg-amber-200/80' : 'bg-white/25'}`} />}
              <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] tracking-[0.04em] transition-colors duration-500 ${k === stage ? 'border-amber-200/90 bg-amber-200/20 text-amber-50 shadow-[0_0_14px_rgba(255,214,140,.45)]' : k < stage ? 'border-amber-200/40 bg-black/30 text-amber-100/70' : 'border-white/20 bg-black/30 text-white/45'}`}>
                {k < stage ? '✓ ' : ''}
                {s}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <TemplePlate>
        {(bowl) => {
          const { x, y, w, W, H } = bowl;
          // {bati} on the floor at the bowl's near left side, about the bowl's height, looking on
          const bs = Math.min(w * 0.6, 120);
          const bx = x - w * 0.68;
          const feet = y + w * 0.36;
          const bTop = feet - bs;
          // the kororin floats over the water, clear of {bati}'s balloon
          const kb = Math.min(w * 0.76, 150);
          const ky = Math.min(y - w * 1.1, bTop - 96 - kb / 2);
          // where it flies: Saturn (or the record) high at the top right
          const dest = { x: W - 54, y: Math.max(150, ky - kb * 0.9) };
          const balloonBati = bubble && bubble.bati !== false;
          return (
            <>
              {/* the water: brighter while words go in and the kororin forms; ripples follow the voice */}
              <span aria-hidden className="holo-pool absolute z-[4] rounded-[50%] transition-opacity duration-500" style={{ left: x - w * 0.46, top: y - w * 0.12, width: w * 0.92, height: w * 0.24, opacity: streaming || phase === 'forming' ? 1 : 0.35, filter: `blur(4px) brightness(${1.4 + loud})` }} />
              {(streaming || phase === 'forming') &&
                [0, 0.6, 1.2].map((d) => (
                  <span key={d} aria-hidden className="bk-ripple absolute z-[4] rounded-[50%] border border-cyan-100/80" style={{ left: x, top: y, width: w * 0.86, height: w * 0.2, animationDelay: `${d}s`, boxShadow: '0 0 10px rgba(150,230,255,.6)' }} />
                ))}
              {/* the voice streams into the water as light, from the mic */}
              {streaming &&
                Array.from({ length: 9 }, (_, k) => (
                  <span
                    key={k}
                    aria-hidden
                    className="bk-stream absolute z-[9] h-2 w-2 rounded-full bg-cyan-50"
                    style={{ left: x - 4 + (((k * 37) % 9) - 4) * 3, top: y - 4, ['--fx' as string]: `${W / 2 - x + (((k * 53) % 11) - 5) * 9}px`, ['--fy' as string]: `${H - 110 - y}px`, animationDelay: `${(k * 0.17).toFixed(2)}s`, boxShadow: '0 0 10px 3px rgba(150,230,255,.85)' } as CSSProperties}
                  />
                ))}
              {/* the heard words float over the water and sink into it */}
              {phase === 'forming' && words && (
                <p key={`w${made}`} className="bk-sink absolute z-[10] max-w-[80vw] whitespace-nowrap text-center text-[17px] text-[#fff6dc] [text-shadow:0_0_12px_rgba(120,220,255,.95),0_1px_3px_#000]" style={{ left: x, top: y - w * 0.55, ['--sink' as string]: `${w * 0.5}px`, fontFamily: SERIF } as CSSProperties} data-testid="bowl-sinking">
                  {words.length > 18 ? `${words.slice(0, 18)}…` : words}
                </p>
              )}
              {phase === 'forming' && <span key={`f${made}`} aria-hidden className="bk-flash absolute z-[5] rounded-full" style={{ left: x, top: y, width: w * 1.1, height: w * 0.5, background: 'radial-gradient(ellipse at center, rgba(255,255,255,.95), rgba(160,235,255,.55) 40%, transparent 70%)' }} />}
              {/* the beam of light between the water and the kororin */}
              {(phase === 'singing' || phase === 'ready') && <span aria-hidden className="bk-beam pointer-events-none absolute z-[5]" style={{ left: x - w * 0.2, top: ky, width: w * 0.4, height: y - ky, background: 'linear-gradient(to right, rgba(120,220,255,0), rgba(150,230,255,.7) 30%, rgba(255,255,255,.9) 50%, rgba(150,230,255,.7) 70%, rgba(120,220,255,0))', WebkitMaskImage: 'linear-gradient(to top, #000, rgba(0,0,0,.6) 70%, transparent)', maskImage: 'linear-gradient(to top, #000, rgba(0,0,0,.6) 70%, transparent)', filter: 'blur(3px)' }} />}
              {/* the kororin: up out of the water, singing over it */}
              {ball && (
                <div
                  key={`k${made}`}
                  className={phase === 'flying' ? 'bk-fly absolute z-[8]' : phase === 'forming' ? 'bk-emerge absolute z-[8]' : 'bk-bob absolute z-[8]'}
                  style={{ left: x, top: ky, width: kb, height: kb, ['--up' as string]: `${y - ky}px`, ['--dx' as string]: `${dest.x - x}px`, ['--dy' as string]: `${dest.y - ky}px` } as CSSProperties}
                  data-testid="bowl-ball"
                >
                  <span className={`relative block h-full w-full ${phase === 'singing' ? 'bk-sing' : ''}`} style={{ transformOrigin: '50% 90%' }}>
                    <span aria-hidden className="absolute -inset-[18%] rounded-full" style={{ background: 'radial-gradient(circle, rgba(190,240,255,.55), transparent 65%)' }} />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {figure && <img src={figure} alt="コロリン" className="relative h-full w-full object-contain drop-shadow-[0_0_16px_rgba(160,230,255,.8)]" />}
                    {(phase === 'singing' || phase === 'ready') && (
                      <span className="shades-drop absolute left-[22%] right-[22%] top-[30%]" style={{ aspectRatio: '1 / 1' }}>
                        <Shades kind="round" className="h-full w-full" />
                      </span>
                    )}
                  </span>
                </div>
              )}
              {phase === 'flying' && <span key={`t${made}`} aria-hidden className="bk-trail pointer-events-none absolute z-[7] origin-left" style={{ left: x, top: ky, width: Math.hypot(dest.x - x, dest.y - ky), height: 3, transform: `rotate(${Math.atan2(dest.y - ky, dest.x - x)}rad)`, background: 'linear-gradient(to right, rgba(255,240,200,0), rgba(255,240,200,.9))', filter: 'blur(1px)' }} />}
              {/* where it flies to */}
              {(phase === 'flying' || phase === 'flown') && (
                <span className="bk-dest absolute z-[8] grid place-items-center rounded-full" style={{ left: dest.x, top: dest.y, width: 56, height: 56, background: 'radial-gradient(circle, rgba(255,230,170,.35), transparent 70%)' }} data-testid="bowl-dest">
                  {scope === 'planet' ? <SaturnGlyph size={46} /> : scope === 'dachi' ? <DachiGlyph size={40} /> : <RecordGlyph size={40} />}
                  {phase === 'flown' && <span aria-hidden className="bk-land absolute left-1/2 top-1/2 h-14 w-14 rounded-full border-2 border-amber-100/90" />}
                </span>
              )}
              {/* the words it sings */}
              {phase === 'singing' && words && (
                <p className="bk-in absolute inset-x-6 z-[9] text-center text-[16px] leading-relaxed text-[#fff6dc] [text-shadow:0_0_12px_rgba(120,220,255,.9),0_1px_3px_#000]" style={{ top: ky - kb / 2 - 44, fontFamily: SERIF }} data-testid="bowl-words">
                  ♪ {words} ♪
                </p>
              )}
              {/* {bati}, on the floor beside the bowl */}
              {bati && (
                <>
                  <span aria-hidden className="absolute z-[5] rounded-[50%] bg-black/45 blur-[3px]" style={{ left: bx - bs * 0.34, top: feet - bs * 0.06, width: bs * 0.68, height: bs * 0.13 }} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={bati} alt="" className={`pointer-events-none absolute z-[6] object-contain object-bottom drop-shadow-[0_6px_10px_rgba(0,0,0,.5)] ${talking ? 'bk-talk' : ''}`} style={{ left: bx - bs / 2, top: bTop, width: bs, height: bs }} data-testid="bowl-bati" />
                </>
              )}
              {/* the line now: {bati}'s in a balloon over its head; OBOLON's over the scene */}
              {bubble && (
                <div
                  key={bubble.text}
                  className="bk-in absolute z-[20]"
                  style={balloonBati && bati ? { left: 14, bottom: H - bTop + 12, maxWidth: Math.min(270, W - 28), fontFamily: SERIF } : { left: 16, right: 16, top: Math.max(150, ky - kb / 2 - 30), fontFamily: SERIF }}
                  data-testid="bowl-bubble"
                >
                  <div className="relative rounded-2xl border border-amber-100/30 bg-[#0b0f2a]/80 px-3.5 py-2.5 text-[15px] leading-relaxed text-amber-50 shadow-[0_0_18px_rgba(140,190,255,.25)] backdrop-blur-sm">
                    <span className="mb-0.5 block text-[11px] tracking-[0.2em] text-amber-200/80">{bubble.name}</span>
                    {bubble.text}
                    {voiceLoading && (
                      <span aria-hidden className="ml-1 inline-flex gap-0.5 align-middle">
                        {[0, 0.2, 0.4].map((d) => (
                          <span key={d} className="bk-dots inline-block h-1 w-1 rounded-full bg-amber-100" style={{ animationDelay: `${d}s` }} />
                        ))}
                      </span>
                    )}
                    {balloonBati && bati && <span aria-hidden className="absolute -bottom-[7px] h-3 w-3 rotate-45 border-b border-r border-amber-100/30 bg-[#0b0f2a]/80" style={{ left: Math.max(18, bx - 14 - 6) }} />}
                  </div>
                </div>
              )}
              {/* the fly buttons, under the bowl (none for the first one: it flies to Saturn by itself) */}
              {choose && (phase === 'ready' || phase === 'flying') && (
                <div className="absolute inset-x-0 z-[12] flex items-end justify-center gap-1" style={{ top: Math.min(feet + 26, H - 200) }} data-testid="bowl-fly">
                  <MagicButton kind="planet" label="土星に飛ばす" onClick={() => void fly('planet')} disabled={phase !== 'ready'} />
                  <MagicButton kind="dachi" label="ダチに飛ばす" onClick={() => void fly('dachi')} disabled={phase !== 'ready'} />
                  <MagicButton kind="mine" label="マイレコードに飛ばす" onClick={() => void fly('mine')} disabled={phase !== 'ready'} />
                </div>
              )}
            </>
          );
        }}
      </TemplePlate>
      {/* reading the words out of the water */}
      {phase === 'making' && (
        <p className="pb-safe absolute inset-x-0 bottom-12 z-[40] text-center text-[13px] tracking-[0.2em] text-cyan-50/90 [text-shadow:0_1px_6px_#000]" style={{ fontFamily: SERIF }} data-testid="bowl-making">
          ことばが、水にとけていく…
        </p>
      )}
      {/* the mic: tapped on, tapped off (client 2026-12-03) */}
      {micOn && (
        <div className="pb-safe absolute inset-x-0 bottom-6 z-[40] flex flex-col items-center gap-2">
          {phase === 'flown' && (
            <button type="button" onClick={onDone} className="mb-2 rounded-full border border-amber-200/70 bg-amber-200/15 px-10 py-2.5 text-[15px] tracking-[0.25em] text-amber-50 shadow-[0_0_18px_rgba(255,210,130,.35)]" style={{ fontFamily: SERIF }} data-testid="bowl-next">
              次へ
            </button>
          )}
          {r.advice ? (
            <MicNotice advice={r.advice} className="px-4 text-center text-xs text-rose-200" linkClass="ml-1 rounded-full border border-rose-200/60 px-2 py-0.5 text-[11px] font-bold text-rose-50" />
          ) : (
            <p className="text-[12.5px] tracking-wider text-[#dfe4ff]/85 [text-shadow:0_1px_4px_#000]" style={{ fontFamily: SERIF }} data-testid="bowl-mic-note">
              {r.recording ? `ことばを、水に吹きこんでいる… ${r.elapsed}秒（もう一度タップで終わる）` : phase === 'flown' ? 'もう一つ作るなら、マイクをタップして水に話しかけてね' : r.asked ? 'もう一度、マイクをタップして水に話しかけてね' : 'マイクをタップして、水に話しかけてね'}
            </p>
          )}
          <div className="relative flex items-center gap-5">
            {r.recording && <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 rounded-full border-2 border-cyan-100/70 bg-cyan-200/10" style={{ width: phase === 'flown' ? 60 : 78, height: phase === 'flown' ? 60 : 78, transform: `translate(-50%,-50%) scale(${(1.15 + loud * 0.8).toFixed(3)})`, transition: 'transform 90ms linear' }} />}
            <button
              type="button"
              data-testid="bowl-mic"
              aria-label={r.recording ? '話しおえる' : '水に話しかける'}
              aria-pressed={r.recording}
              onClick={() => {
                if (r.recording) return r.release();
                bargeIn({ mic: true });
                r.press();
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`relative grid touch-none select-none place-items-center rounded-full text-[#070b24] transition ${r.recording ? 'scale-105' : ''}`}
              style={{ width: phase === 'flown' ? 60 : 78, height: phase === 'flown' ? 60 : 78, background: 'radial-gradient(circle at 35% 30%,#ffffff,#d4f4ff 55%,#8fd3ff)', boxShadow: r.recording ? '0 0 0 14px rgba(150,230,255,.16),0 0 48px rgba(140,220,255,.85)' : '0 0 0 6px rgba(210,240,255,.16),0 0 32px rgba(140,210,255,.55)' }}
            >
              <MicGlyph className={phase === 'flown' ? 'h-[24px] w-[24px]' : 'h-[30px] w-[30px]'} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
