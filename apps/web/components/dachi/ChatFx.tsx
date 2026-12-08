'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimeCutIn, type CutBand } from '@/components/player/stage/AnimeCutIn';
import { pickVariant, type Variant } from '@/lib/talk/variety';
import type { ChatMood } from '@/lib/talk/chatFx';
import { sfxGain } from '@/lib/sfxVolume';
import { usePartner } from '@/lib/partner';
import { MiniVoiceSettings } from './MiniVoiceSettings';
import { FX_CHANGED, FX_LEVEL_LABEL, FX_LEVELS, MOOD_COLOUR, MOOD_SHOUT, fullPlan, fxPlan, readFxSettings, saveFxSettings, type FxLevel, type FxMessage, type FxPlan, type FxSettings } from '@/lib/talk/chatFx';

/**
 * The ダチ talk's ギャグ and 演出 on the screen (client 2026-12-08; the rules in lib/talk/chatFx.ts):
 *  - useChatFx: the viewer's two dials for this chat, and `play(msg)` for each NEW line (never the history) — what the
 *    rules allow plays: a cut-in (the anime band, or the comic panel), the drama camera, a soft chime / boing
 *  - ChatFxLayer: draws the cut-in / the drama shot over the stage (a tap skips; reduced motion: none of it)
 *  - FxDial: the small rune dial in the talk's header — ギャグ and 演出, each つよめ / ふつう / ひかえめ
 * Only transforms and opacity animate; a slow phone (frames over ~22 ms) drops to the light version by itself.
 */

export type FxSpeaker = { name: string; face: string | null; stand: string | null };
export type FxShot =
  | { kind: 'cut'; style: 'anime' | 'comic'; key: string; who: FxSpeaker; words: string; colour: string; /** the mood's band (a variant picked with no recent repeat) */ band?: CutBand }
  | { kind: 'drama'; key: string; who: FxSpeaker; listener: { back: string | null; stand: string | null; me: boolean }; ms: number; /** a slow phone: no blur (filters are the costly part) */ lite?: boolean };

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** a phone that can't keep up (the frame loop measured over ~1 s): the light version */
function useSlowPhone() {
  const slow = useRef(false);
  useEffect(() => {
    let n = 0;
    let t0 = 0;
    let raf = 0;
    const tick = (t: number) => {
      if (!t0) t0 = t;
      n++;
      if (t - t0 > 1000) {
        slow.current = (t - t0) / n > 22;
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return slow;
}

export function useChatFx(chat: string | null, opts: { group?: boolean } = {}) {
  const [settings, setSettings] = useState<FxSettings>(() => readFxSettings(chat, { reduced: reducedMotion(), group: opts.group }));
  useEffect(() => {
    const again = () => setSettings(readFxSettings(chat, { reduced: reducedMotion(), group: opts.group }));
    again();
    window.addEventListener(FX_CHANGED, again);
    return () => window.removeEventListener(FX_CHANGED, again);
  }, [chat, opts.group]);
  const last = useRef({ cut: 0, drama: 0, day: '' });
  const [shot, setShot] = useState<FxShot | null>(null);
  const slow = useSlowPhone();
  const play = useCallback(
    (m: FxMessage, who: FxSpeaker, listener: { back: string | null; stand: string | null; me: boolean }): FxPlan => {
      const now = Date.now();
      const day = new Date(now).toDateString();
      const firstOfDay = last.current.day !== day;
      last.current.day = day;
      const plan = fxPlan(m, { ...settings, group: opts.group, now, lastCutAt: last.current.cut, lastDramaAt: last.current.drama, firstOfDay });
      if (plan.cutIn) {
        last.current.cut = now;
        const words = m.text.trim() ? [...m.text.trim()].slice(0, 18).join('') : MOOD_SHOUT[plan.mood] || '…';
        setShot({ kind: 'cut', style: plan.cutStyle, key: `c${now}`, who, words, colour: MOOD_COLOUR[plan.mood], band: cutBandOf(plan.mood) });
      } else if (plan.drama) {
        last.current.drama = now;
        setShot({ kind: 'drama', key: `d${now}`, who, listener, ms: 2600, lite: slow.current });
      }
      if (plan.sfx) playSfx(plan.sfx);
      return plan;
    },
    [settings, opts.group, slow],
  );
  /** a ✨ 見せ場 the viewer chose to watch: the whole show (reduced motion still shows none of the motion) */
  const replay = useCallback((m: FxMessage, who: FxSpeaker, listener: { back: string | null; stand: string | null; me: boolean }): FxPlan => {
    const plan = fullPlan(m);
    const now = Date.now();
    if (plan.cutIn) setShot({ kind: 'cut', style: plan.cutStyle, key: `c${now}`, who, words: m.text.trim() ? [...m.text.trim()].slice(0, 18).join('') : MOOD_SHOUT[plan.mood] || '…', colour: MOOD_COLOUR[plan.mood], band: cutBandOf(plan.mood) });
    else if (plan.drama) setShot({ kind: 'drama', key: `d${now}`, who, listener, ms: 2600 });
    if (plan.sfx) playSfx(plan.sfx);
    return plan;
  }, []);
  return { settings, shot, play, replay, clear: () => setShot(null) };
}

/** a soft chime (two bell partials) or a bouncy boing — synthesized, short, at the SFX setting (小 / 中 / オフ) */
let ctx: AudioContext | null = null;
export function playSfx(kind: 'chime' | 'boing') {
  const g = sfxGain() * 0.35;
  if (!g || typeof window === 'undefined') return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = g;
    out.connect(ctx.destination);
    if (kind === 'chime') {
      for (const [f, d] of [
        [1318, 0],
        [1976, 0.07],
      ]) {
        const o = ctx.createOscillator();
        const e = ctx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        e.gain.setValueAtTime(0, t + d);
        e.gain.linearRampToValueAtTime(0.5, t + d + 0.01);
        e.gain.exponentialRampToValueAtTime(0.001, t + d + 0.9);
        o.connect(e).connect(out);
        o.start(t + d);
        o.stop(t + d + 1);
      }
    } else {
      const o = ctx.createOscillator();
      const e = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(520, t + 0.08);
      o.frequency.exponentialRampToValueAtTime(160, t + 0.32);
      e.gain.setValueAtTime(0.6, t);
      e.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      o.connect(e).connect(out);
      o.start(t);
      o.stop(t + 0.4);
    }
  } catch {
    /* no sound here */
  }
}

/**
 * client 2026-12-08: the cut-in's band by the mood — joy warm gold-pink with sparkles, surprise electric cyan with speed
 * lines, moved deep indigo with a soft glow, laugh bright pop, magic moon-silver with runes — two or more variants each
 * (and a rare gold one), picked with no recent repeat; all inside the temple palette (deep ends, one bright edge).
 */
const B = (c: string, b0: string, b1: string, edge: string, deco: CutBand['deco']): CutBand => ({ c, b0, b1, edge, deco });
const GOLD_JACKPOT: Variant<CutBand> = { id: 'jackpot-gold', value: B('#ffd36b', '#2a1604', '#3a1a08', '#fff3c4', 'sparkle'), jackpot: true };
const CUT_BANDS: Partial<Record<ChatMood, Variant<CutBand>[]>> = {
  joy: [
    { id: 'joy-a', value: B('#f2b85a', '#1d0f14', '#3a1730', '#ffe7b0', 'sparkle') },
    { id: 'joy-b', value: B('#f59ab8', '#1a0c1e', '#3b1428', '#ffd9e6', 'sparkle') },
    { id: 'joy-c', value: B('#f6c56b', '#170d22', '#2c1640', '#fff1cf', 'glow') },
  ],
  celebrate: [
    { id: 'cel-a', value: B('#f2c14e', '#1c1006', '#3a1e0a', '#fff3c4', 'sparkle') },
    { id: 'cel-b', value: B('#ff9fc4', '#1a0a18', '#2f1030', '#ffe0ee', 'pop') },
  ],
  praise: [
    { id: 'pr-a', value: B('#f2c14e', '#1a1206', '#33200a', '#fff0c0', 'sparkle') },
    { id: 'pr-b', value: B('#9fe3c8', '#06161a', '#0c2a2a', '#dffff3', 'glow') },
  ],
  surprise: [
    { id: 'sur-a', value: B('#46d2ff', '#030a1c', '#071a3a', '#d8f8ff', 'speed') },
    { id: 'sur-b', value: B('#7ae7ff', '#020814', '#0b1440', '#ffffff', 'speed') },
  ],
  shock: [
    { id: 'sh-a', value: B('#6fb8ff', '#02040e', '#0a0f2a', '#e6f2ff', 'speed') },
    { id: 'sh-b', value: B('#b4c2ff', '#05040f', '#151034', '#ffffff', 'speed') },
  ],
  moved: [
    { id: 'mv-a', value: B('#8f8cff', '#050722', '#12124a', '#e2e0ff', 'glow') },
    { id: 'mv-b', value: B('#c9a0ff', '#0a0620', '#1e1040', '#efe2ff', 'glow') },
  ],
  laugh: [
    { id: 'la-a', value: B('#ffb547', '#1d0d03', '#341808', '#fff0cf', 'pop') },
    { id: 'la-b', value: B('#ff8fb1', '#1c0710', '#36102a', '#ffe4ee', 'pop') },
    { id: 'la-c', value: B('#7fe0a8', '#04140c', '#0a2a1a', '#e5fff0', 'pop') },
  ],
  magic: [
    { id: 'mg-a', value: B('#c9d6ff', '#04071c', '#10183e', '#f2f6ff', 'rune') },
    { id: 'mg-b', value: B('#9fe8ff', '#020a1a', '#0a2036', '#e8fbff', 'rune') },
  ],
};
/** a band for this mood (other moods: the calm moon-silver pair) */
export function cutBandOf(mood: ChatMood): CutBand | undefined {
  const list = CUT_BANDS[mood] ?? [
    { id: `${mood}-a`, value: B(MOOD_COLOUR[mood], '#05071c', '#141a40', '#eef0ff', 'glow') },
    { id: `${mood}-b`, value: B(MOOD_COLOUR[mood], '#07051a', '#1a1038', '#ffffff', 'sparkle') },
  ];
  return pickVariant(`cutband:${mood}`, [...list, GOLD_JACKPOT]) ?? undefined;
}

/** the cut-in / the drama shot over the stage; a tap skips */
export function ChatFxLayer({ shot, onDone }: { shot: FxShot | null; onDone: () => void }) {
  const [out, setOut] = useState(false);
  const words = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shot) return;
    setOut(false);
    const total = shot.kind === 'cut' ? 1700 : shot.ms;
    const a = window.setTimeout(() => setOut(true), total - 350);
    const b = window.setTimeout(onDone, total);
    // the anime band's words pop in over ~0.6 s (LyricBurst reads `--said`)
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 600);
      words.current?.style.setProperty('--said', String(k));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot?.key]);
  if (!shot || reducedMotion()) return null;
  return (
    <div className="absolute inset-x-0 top-0 z-[30] h-[min(56svh,520px)] motion-reduce:hidden" onClick={onDone} data-testid="chat-fx" data-shot={shot.kind === 'cut' ? `cut-${shot.style}` : 'drama'}>
      <style>{FX_CSS}</style>
      {shot.kind === 'cut' && shot.style === 'anime' && (
        <AnimeCutIn out={out} name={shot.who.name} face={shot.who.stand ?? shot.who.face} bust band={shot.band} colour={shot.colour} words={shot.words} wordsKey={shot.key} wordsRef={words} style={{ top: '22%', left: 0, right: 0, height: 190, zIndex: 31 }} testId="chat-cutin" />
      )}
      {shot.kind === 'cut' && shot.style === 'comic' && <ComicCut shot={shot} out={out} />}
      {shot.kind === 'drama' && <DramaShot shot={shot} out={out} />}
    </div>
  );
}

/** the comic cut-in (ギャグ): a tilted manga panel with speed lines, the face popping, the word stamped big */
function ComicCut({ shot, out }: { shot: Extract<FxShot, { kind: 'cut' }>; out: boolean }) {
  return (
    <div className="absolute inset-x-3 top-[20%] h-[170px]" style={{ animation: out ? 'cfx-out .35s ease-in both' : 'cfx-in .32s cubic-bezier(.2,1.6,.4,1) both' }} data-testid="chat-cutin-comic">
      <div className="absolute inset-0 overflow-hidden rounded-[6px] border-[3px] border-[#1a2350]" style={{ rotate: '-3deg', background: `repeating-conic-gradient(from 0deg at 30% 50%, ${shot.colour} 0deg 6deg, #fff8e6 6deg 12deg)`, boxShadow: '6px 6px 0 #1a2350' }}>
        {shot.who.face || shot.who.stand ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={(shot.who.face ?? shot.who.stand)!} alt="" className="absolute bottom-0 left-[6%] h-[118%] w-auto object-contain" style={{ animation: 'cfx-boing .6s .1s cubic-bezier(.2,1.8,.4,1) both' }} />
        ) : null}
        <span className="absolute right-[6%] top-1/2 max-w-[58%] -translate-y-1/2 text-right text-[30px] leading-[1.05]" style={{ fontFamily: "'Dela Gothic One','Zen Maru Gothic',sans-serif", color: '#fff', WebkitTextStroke: '2px #1a2350', paintOrder: 'stroke fill', rotate: '-4deg', animation: 'cfx-stamp .45s .18s cubic-bezier(.2,1.8,.4,1) both' }}>
          {shot.words}
        </span>
        <span className="absolute left-2 top-1.5 text-[12px] font-bold text-[#1a2350]">{shot.who.name}</span>
      </div>
    </div>
  );
}

/**
 * The drama camera: an over-the-shoulder shot like a TV drama — the speaker centred and lit, the listener big in the
 * foreground, blurred, the back of their head; a quick zoom-in punch, then it hands back to the side-by-side stage.
 */
function DramaShot({ shot, out }: { shot: Extract<FxShot, { kind: 'drama' }>; out: boolean }) {
  const back = shot.listener.back;
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ animation: out ? 'dfx-out .35s ease-in both' : 'dfx-in .3s ease-out both' }} data-testid="chat-drama">
      {/* round 3: an opaque set of its own (the talk behind no longer shows through), a warm key light on the speaker */}
      <div className="absolute inset-0 bg-[#070a22]" />
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 55% 65% at 58% 42%, rgba(255,226,170,.30), rgba(60,70,140,.18) 45%, rgba(7,10,34,0) 75%)' }} />
      {/* the speaker, centred and lit, with the punch-in */}
      {shot.who.stand && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shot.who.stand} alt="" className="absolute bottom-[-38%] left-[58%] h-[130%] w-auto max-w-none -translate-x-1/2 object-contain" style={{ filter: 'drop-shadow(0 0 22px rgba(255,230,170,.35))', animation: `dfx-punch ${shot.ms}ms cubic-bezier(.3,.7,.3,1) both`, transformOrigin: '50% 28%' }} />
      )}
      {/* the listener: big, near, blurred, the back of the head at the lower left */}
      {back ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={back} alt="" className="absolute bottom-[-118%] left-[-34%] h-[190%] w-auto max-w-none object-contain" style={{ filter: shot.lite ? 'brightness(.6)' : 'blur(5px) brightness(.7)' }} data-testid="drama-back" />
      ) : shot.listener.stand ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shot.listener.stand} alt="" className="absolute bottom-[-118%] left-[-38%] h-[190%] w-auto max-w-none object-contain" style={{ filter: shot.lite ? 'brightness(.18)' : 'blur(6px) brightness(.18) saturate(.4)', transform: 'scaleX(-1)' }} data-testid="drama-back" />
      ) : null}
      {/* letterbox bars */}
      <span className="absolute inset-x-0 top-0 h-[7%] bg-black/80" style={{ animation: 'dfx-bar .4s ease-out both' }} />
      <span className="absolute inset-x-0 bottom-0 h-[7%] bg-black/80" style={{ animation: 'dfx-bar .4s ease-out both' }} />
    </div>
  );
}

const FX_CSS = `
@keyframes cfx-in{0%{opacity:0;transform:scale(.6) rotate(-8deg)}100%{opacity:1;transform:scale(1) rotate(0)}}
@keyframes cfx-out{to{opacity:0;transform:translateX(30%) rotate(6deg)}}
@keyframes cfx-boing{0%{transform:translateY(40%) scale(.8)}60%{transform:translateY(-6%) scale(1.06)}100%{transform:none}}
@keyframes cfx-stamp{0%{opacity:0;transform:translateY(-50%) scale(2.4)}100%{opacity:1;transform:translateY(-50%) scale(1)}}
@keyframes dfx-in{from{opacity:0}to{opacity:1}}
@keyframes dfx-out{to{opacity:0}}
@keyframes dfx-bar{from{transform:scaleY(0)}to{transform:scaleY(1)}}
@keyframes dfx-punch{0%{transform:translateX(-50%) scale(1)}30%{transform:translateX(-50%) scale(1.04)}36%{transform:translateX(-50%) scale(1.16)}100%{transform:translateX(-50%) scale(1.2)}}
`;

/**
 * client 2026-12-09: the talk's settings as a sheet — ギャグ / 演出 and your mini voice — opened through {bati}
 * (「ミニ声をえらぶ」) or the one-time quiet hint (the talk keeps no buttons of its own)
 */
export function ChatSettingsSheet({ chat, settings, onClose }: { chat: string; settings: FxSettings; onClose: () => void }) {
  const row = (k: keyof FxSettings, label: string) => (
    <div className="mb-2">
      <p className="mb-1 px-1 text-[12.5px] font-bold tracking-[0.1em] text-amber-100/90">{label}</p>
      <div className="flex gap-1">
        {FX_LEVELS.map((l: FxLevel) => (
          <button
            key={l}
            onClick={() => saveFxSettings(chat, { [k]: l })}
            aria-pressed={settings[k] === l}
            className={`min-h-[44px] flex-1 rounded-xl px-2 text-[14px] font-bold ${settings[k] === l ? 'bg-[linear-gradient(180deg,#fff3cf,#e2c27a)] text-[#2a1d05]' : 'border border-[rgba(240,215,150,.25)] bg-white/[.05] text-[#f4f1ff]'}`}
            data-testid={`fx-${k}-${l}`}
          >
            {FX_LEVEL_LABEL[l]}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center" data-testid="chat-settings">
      <button aria-label="とじる" onClick={onClose} className="absolute inset-0 cursor-default bg-black/40" />
      <div className="pb-safe relative mb-0 max-h-[80vh] w-full max-w-md overflow-y-auto rounded-t-[26px] border border-[rgba(240,215,150,.3)] bg-[rgba(12,17,52,.97)] p-4 shadow-[0_-12px_32px_rgba(0,0,0,.5)] backdrop-blur-xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[rgba(240,215,150,.35)]" />
        {row('show', '演出')}
        {row('gag', 'ギャグ')}
        <MiniVoiceSettings />
        <button onClick={onClose} className="mt-1 min-h-[44px] w-full rounded-xl border border-[rgba(240,215,150,.3)] text-[14px] font-bold text-[#f1dfae]">
          できた
        </button>
      </div>
    </div>
  );
}

/** the rune dial in the talk's header: ギャグ and 演出, each つよめ / ふつう / ひかえめ (yours only; for this chat) */
export function FxDial({ chat, settings }: { chat: string; settings: FxSettings }) {
  const [open, setOpen] = useState(false);
  const partner = usePartner();
  const row = (k: keyof FxSettings, label: string) => (
    <div className="mb-2">
      <p className="mb-1 px-1 text-[12.5px] font-bold tracking-[0.1em] text-amber-100/90">{label}</p>
      <div className="flex gap-1">
        {FX_LEVELS.map((l: FxLevel) => (
          <button
            key={l}
            onClick={() => saveFxSettings(chat, { [k]: l })}
            aria-pressed={settings[k] === l}
            className={`min-h-[44px] flex-1 rounded-xl px-2 text-[14px] font-bold ${settings[k] === l ? 'bg-[linear-gradient(180deg,#fff3cf,#e2c27a)] text-[#2a1d05]' : 'border border-[rgba(240,215,150,.25)] bg-white/[.05] text-[#f4f1ff]'}`}
            data-testid={`fx-${k}-${l}`}
          >
            {FX_LEVEL_LABEL[l]}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <span className="relative">
      <button onClick={() => setOpen((o) => !o)} aria-label="ギャグと演出" aria-expanded={open} className="grid h-11 w-11 place-items-center rounded-full border border-[rgba(240,215,150,.35)] bg-[rgba(16,22,64,.46)] backdrop-blur-[10px]" data-testid="fx-dial">
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="#f1dfae" strokeWidth="1.5" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="5.5" strokeDasharray="2 2.2" />
          <path d="M12 3v3M12 18v3M3 12h3M18 12h3" strokeLinecap="round" />
          <path d="m12 9 1.2 3-1.2 3-1.2-3Z" fill="#f1dfae" />
        </svg>
      </button>
      {open && (
        <>
          <button aria-label="とじる" onClick={() => setOpen(false)} className="fixed inset-0 z-[60] cursor-default" />
          <div className="absolute right-0 top-[52px] z-[61] w-[260px] rounded-2xl border border-[rgba(240,215,150,.3)] bg-[rgba(12,17,52,.96)] p-3 shadow-[0_12px_32px_rgba(0,0,0,.5)] backdrop-blur-xl" data-testid="fx-dial-panel">
            {row('gag', 'ギャグ')}
            {row('show', '演出')}
            <p className="px-1 text-[11.5px] leading-snug text-[#c9cff5]/75">あなたの画面だけ。{partner.name}に「もっとふざけて」「しっとりにして」でも変わるよ</p>
          </div>
        </>
      )}
    </span>
  );
}
