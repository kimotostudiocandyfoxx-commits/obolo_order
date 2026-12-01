'use client';

import { MicAura } from '@/components/mic/MicAura';
import { CardGlyph } from '@/components/dachi/CardScan';
import { ShellEggFx, SmallEgg } from '@/components/bati/SmallEgg';
import { isDemoMode } from '@/lib/onboarding/demoMode';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { motionUrl, SE_FILES, seUrl, spriteUrl, stillUrl } from '@/lib/onboarding/media';
import type { PictureFx, SoundFx } from '@/lib/onboarding/script';
import { playPreset, type Preset } from '@/lib/story/sfx';
import { IconButton } from '@/components/story/parts';
import { TicketArt } from '@/components/story/Ticket';
import { SpeakingDots } from '@/components/story/SpeakingDots';
import { micTrouble, useDictation } from '@/lib/useDictation';
import { RECORD_NOTICE_POLITE, TYPING_FALLBACK, nextMisses, offerTyping } from '@/lib/mic/core';
import { useRecordNotice } from '@/lib/mic/useRecordNotice';
import { useVoiceEdit, VoiceText } from '@/components/mic/VoiceText';
import { useMicTapGuard } from '@/components/mic/useMicTapGuard';
import { nameCharsOk } from '@obolo/shared';
import { LineIcon } from '@/components/LineIcon';

/**
 * Pieces of the first journey's story (docs/story-rewrite/土星まで_UI引き継ぎ.md, 2026-10-14) that the
 * player shows on top of the pictures: the age answer, the eight riddle cards and the riddle book,
 * Bluena's square screen, the picture effects, the "stop for today" and the 88-minute screens.
 */

// --- sound effects ---------------------------------------------------------------------------------
let ctx: AudioContext | null = null;
/** Create the audio context inside the first tap (iOS). */
export function unlockSfx() {
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    /* no audio */
  }
}
/** the made sounds a story sound falls back to when its file is not there */
const NEAREST: Record<string, Preset> = { 'gate-close': 'thud', smoke: 'whoosh', rocket: 'whoosh', crackers: 'pop', 'egg-crack': 'pop', paper: 'whoosh', stamp: 'thud', footsteps: 'knock', portal: 'magic', whip: 'whoosh', glint: 'sparkle', 'stone-door': 'thud', 'hall-reveal': 'magic', beam: 'magic', 'star-sky': 'sparkle', 'streak-up': 'whoosh', 'zoom-back': 'whoosh', 'gem-hum': 'chime', dissolve: 'sparkle', 'into-light': 'magic' };
const seBuffers = new Map<string, Promise<AudioBuffer | null>>();
/** the sounds already decoded: played in the same moment as the tap, without waiting a turn */
const seReady = new Map<string, AudioBuffer>();
function seBuffer(id: string): Promise<AudioBuffer | null> {
  let p = seBuffers.get(id);
  if (!p && ctx) {
    const c = ctx;
    p = fetch(seUrl(id))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => c.decodeAudioData(b))
      .then((buf) => (seReady.set(id, buf), buf))
      .catch(() => null);
    seBuffers.set(id, p);
  }
  return p ?? Promise.resolve(null);
}
/** Fetch a made sound ahead, so it plays on its cue. */
export function prefetchSfx(sound: SoundFx) {
  if (SE_FILES.has(sound)) void seBuffer(sound);
}
/** sounds that ring on behind the next lines until the player taps on (fadeLongSfx) */
const LONG: ReadonlySet<string> = new Set(['pinpon', 'pinpon-muffled']);
const ringing = new Set<GainNode>();
/** Fade out the sounds that ring on (a tap moved the story on). */
export function fadeLongSfx(ms = 400) {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const g of ringing) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + ms / 1000);
  }
  ringing.clear();
}
export function playSfx(sound: SoundFx, muted: boolean, volume = 1) {
  if (muted || !ctx || volume <= 0) return;
  const c = ctx;
  const synth = () => {
    try {
      playPreset(c, (NEAREST[sound] ?? sound) as Preset, 0.45 * volume);
    } catch {
      /* ignore */
    }
  };
  if (!SE_FILES.has(sound)) return synth();
  const play = (buf: AudioBuffer | null) => {
    if (!buf) return synth();
    const src = c.createBufferSource();
    const g = c.createGain();
    g.gain.value = 0.8 * volume;
    src.buffer = buf;
    src.connect(g).connect(c.destination);
    if (LONG.has(sound)) {
      ringing.add(g);
      src.onended = () => ringing.delete(g);
    }
    src.start();
  };
  const ready = seReady.get(sound);
  if (ready) play(ready);
  else void seBuffer(sound).then(play);
}

// --- a text box with the mic first ----------------------------------------------------------------
/** Mic-first text input in the story's gold style: tap the mic and speak, or type. */
/**
 * Day 1 until Saturn: words are typed, no mic (story M-R41, 2026-10-15 — the voice comes out first on
 * Saturn). StoryPlayer provides false for those days.
 */
export const MicAllowed = createContext(true);

/** M-R130: the first time ⌨ is pressed, one line (then the keyboard opens); remembered on this device */
const KB_NOTICE = 'obolo.kbNotice';
function kbNoticeSeen() {
  try {
    return localStorage.getItem(KB_NOTICE) === '1';
  } catch {
    return false;
  }
}

/** the example under a voice field, from its placeholder (「例：A／B」, 「例「A」「B」」 or plain 「A」 → A) */
function exampleOf(placeholder: string): string {
  const s = placeholder.replace(/^例[：:]?\s*/, '');
  return (/^「([^」]*)」/.exec(s)?.[1] ?? s).split('／')[0];
}

/**
 * The input of every making screen (story M-R130 「声が主役、文字は非常口」): a big 〔🎙 話してみよう〕 in the
 * middle, the words heard shown above it; a small ⌨ in the corner only for when you cannot speak (the first
 * press shows 「声が出せる場所で、また来てね。ここは、声で作る宇宙です」 once, then the keyboard opens anyway).
 * `textFirst`: names (and the days before the voice comes out, MicAllowed=false) stay a plain text field.
 * `steady` (the story's voice answers, client playtest 2026-11-29): the mic never moves under the finger — the heard
 * words have a place of their own kept above it (they grow upwards from its bottom, so a second line, the caret's
 * 〔けす〕, clearing them or the typing field never push the mic), and everything under the mic keeps one size. A tap
 * that would start the mic is ignored for a moment after a layout change or a touch on the words (lib/mic/tapGuard.ts).
 * `bare` (steady only; the look-making screen, client 2026-11-29): no words under the mic (only a short status while it
 * listens or when it cannot), the ⌨ a small round key right beside it (no first-time notice), `beside` the same size at
 * its left, `under` under the heard words in their own place — none of them ever moves the mic.
 */
export function VoiceField({
  value,
  onChange,
  placeholder,
  maxLength = 20,
  multiline = false,
  light = false,
  textFirst = false,
  steady = false,
  bare = false,
  beside,
  under,
  onTyping,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  maxLength?: number;
  multiline?: boolean;
  /** on a white panel (the planet lessons): dark text */
  light?: boolean;
  /** a name: typed, not spoken */
  textFirst?: boolean;
  /** the mic in a fixed place (the story's voice answers) */
  steady?: boolean;
  /** steady: no lines under the mic, the ⌨ beside it */
  bare?: boolean;
  /** bare: a small key at the mic's left (the ⌨ is at its right) */
  beside?: ReactNode;
  /** steady: under the heard words, in their own place (e.g. the send key) */
  under?: ReactNode;
  /** the typing field opened / closed */
  onTyping?: (typing: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  // client 2026-11-27: the heard words are fixed in place (a tap: the caret; the mic puts the new words there)
  const edit = useVoiceEdit(value, onChange);
  const mic = useDictation({ field: ref, value, onChange, maxLength, path: 'story', caret: edit });
  const recordNote = useRecordNotice(mic.listening, mic.engine);
  // the guard on the mic (every layout: the words above it change size, the keyboard opens) — see `steady`
  const wordsBox = useRef<HTMLDivElement>(null);
  const tapGuard = useMicTapGuard(wordsBox);
  const listeningNow = useRef(false);
  listeningNow.current = mic.listening;
  const micTap = tapGuard.guard(() => mic.toggle(), () => listeningNow.current);
  // while they speak, their own figure comes up big (M-R149, components/NeoSpeaking.tsx)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('obolo:speaking', { detail: mic.listening }));
    return () => {
      if (mic.listening) window.dispatchEvent(new CustomEvent('obolo:speaking', { detail: false }));
    };
  }, [mic.listening]);
  const withMic = useContext(MicAllowed);
  const [typing, setTypingState] = useState(false);
  const setTyping = (t: boolean) => {
    setTypingState(t);
    onTyping?.(t);
  };
  const [notice, setNotice] = useState(false);
  // bare: the ⌨ opens the field ready to type
  useEffect(() => {
    if (bare && typing) ref.current?.focus();
  }, [bare, typing]);
  // R21 playtest: takes that heard nothing, in a row — past MISSES_TO_TYPE (or a fault speaking again cannot fix) typing
  // is offered in one line (lib/mic/core offerTyping)
  const [misses, setMisses] = useState(0);
  const wasListening = useRef(false);
  useEffect(() => {
    if (wasListening.current && !mic.listening) setMisses((m) => nextMisses(m, mic.code));
    wasListening.current = mic.listening;
  }, [mic.listening, mic.code]);
  const typeInstead = !typing && !mic.listening && (offerTyping(misses, mic.code) || !mic.supported);
  // no recogniser on this phone: still the mic screen, with the reason in one line (never the keyboard by itself)
  const voiceFirst = withMic && !textFirst;
  const cls = light
    ? `min-w-0 flex-1 rounded-xl border bg-white px-3 py-2 text-slate-800 outline-none placeholder:text-slate-400 ${mic.listening ? 'border-rose-400' : 'border-slate-300 focus:border-amber-400'}`
    : `min-w-0 flex-1 border-b bg-transparent px-2 py-2 text-amber-50 outline-none placeholder:text-white/35 [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] ${mic.listening ? 'border-rose-300' : 'border-amber-100/45 focus:border-amber-200/90'}`;
  const field = multiline ? (
    <textarea ref={ref} className={`${cls} h-24 resize-none`} style={{ fontSize: 17 }} maxLength={maxLength} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  ) : (
    <input ref={ref} className={`${cls} text-center tracking-widest`} style={{ fontSize: 18 }} maxLength={maxLength} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
  );
  const example = isDemoMode() && !value && (
    <button type="button" onClick={() => onChange(exampleOf(placeholder).slice(0, maxLength))} className={`mt-1.5 text-[11px] tracking-wider underline ${light ? 'text-amber-600' : 'text-amber-200/70'}`}>
      例で進む
    </button>
  );

  if (!voiceFirst)
    return (
      <div>
        <div className="flex items-center gap-2">
          {field}
          {withMic && !textFirst && (
            <button type="button" onClick={mic.toggle} disabled={!mic.supported} aria-label="話して入力" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-amber-200/70 bg-black/60 disabled:opacity-30">
              <LineIcon id="mic" className="h-6 w-6" />
            </button>
          )}
        </div>
        {example}
      </div>
    );

  const sub = light ? 'text-slate-400' : 'text-white/55';
  // client 2026-12-01: the words show while they are spoken (lighter until written), also on a first take
  const heardWords = (value || typing || (mic.listening && !!mic.interim)) && (
    <div className={`mb-3 flex w-full gap-2 ${typing ? 'items-center' : 'flex-col'}`}>
      {typing ? field : <VoiceText value={value} edit={edit} interim={mic.interim} locked={mic.listening} tone={light ? 'light' : 'dark'} className={`w-full rounded-xl px-3 py-2 text-center text-[16px] font-bold ${light ? 'bg-amber-50 text-slate-700' : 'bg-white/10 text-amber-50'}`} />}
    </div>
  );
  const notes = (
    <>
      {recordNote && <p className={`mt-0.5 text-center text-[11px] ${sub}`} data-testid="mic-record-notice">{RECORD_NOTICE_POLITE}</p>}
      {typeInstead && (
        <div className="mt-2 flex flex-col items-center" data-testid="mic-type-instead">
          <button type="button" onClick={() => setTyping(true)} className={`rounded-full border px-4 py-1.5 text-[13px] ${light ? 'border-slate-300 text-slate-600' : 'border-amber-200/60 text-amber-50'}`}>
            文字で入れる
          </button>
        </div>
      )}
      {example}
    </>
  );
  const noticeBox = notice && (
    <div className={`mt-3 w-full rounded-2xl p-3 text-center text-[13px] leading-relaxed ${light ? 'bg-slate-100 text-slate-600' : 'bg-black/60 text-amber-50'}`}>
      声が出せる場所で、また来てね。ここは、声で作る宇宙です
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(KB_NOTICE, '1');
          } catch {
            /* private mode */
          }
          setNotice(false);
          setTyping(true);
        }}
        className="mt-2 block w-full text-[12px] underline"
      >
        いまは文字で進む
      </button>
    </div>
  );
  const micButton = (
    <button
      type="button"
      onClick={micTap}
      disabled={!mic.supported}
      aria-label={mic.listening ? '録音をとめる' : '話してみよう'}
      data-testid="voice-mic"
      className="relative flex h-24 w-24 shrink-0 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40"
    >
      {/* the gold mic of the voice answers (client 2026-10-29): a slow breath while it waits; while it listens the voice's
          own light swells with the voice (client 2026-12-01, components/mic/MicAura.tsx) */}
      {!mic.listening && <span className="absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(255,206,120,0.28),transparent_70%)]" style={{ animation: 'micBreath 2.6s ease-in-out infinite' }} />}
      <MicAura level={mic.level} active={mic.listening} light={light} />
      <span className={`absolute inset-0 rounded-full border transition-colors duration-300 ${mic.listening ? 'border-amber-100 bg-[radial-gradient(circle_at_50%_35%,rgba(255,214,140,0.35),rgba(40,26,8,0.92)_70%)] shadow-[0_0_34px_rgba(255,204,120,0.65)]' : 'border-amber-200/70 bg-[radial-gradient(circle_at_50%_30%,rgba(70,48,18,0.95),rgba(8,6,12,0.95)_72%)] shadow-[0_0_22px_rgba(255,204,120,0.3)]'}`} />
      <span className="absolute inset-[7px] rounded-full border border-amber-200/25" />
      <svg viewBox="0 0 24 24" className={`relative h-9 w-9 ${mic.listening ? 'text-amber-50' : 'text-amber-200'}`} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="9" y="3" width="6" height="11" rx="3" fill={mic.listening ? 'currentColor' : 'none'} />
        <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
        <path d="M12 17.5V21M9 21h6" />
      </svg>
    </button>
  );
  // client 2026-11-30: while the take is being written into words, the characters' three bouncing dots — in the line
  // that said 「話しおわったら、もう一度タップ」 (the same height: nothing moves). Client 2026-12-01: only the recorder's last
  // piece is still on its way then (a second or so); the words themselves show while they are spoken
  const transcribing = mic.listening && mic.phase === 'thinking';
  const dots = <SpeakingDots className="inline-flex h-[1em] justify-center align-middle" dot={`h-1.5 w-1.5 ${light ? 'bg-amber-600/80' : 'bg-amber-100/85'}`} testId="voice-transcribing" />;
  const micWords = transcribing ? dots : mic.listening ? '話しおわったら、もう一度タップ' : value ? 'もう一度、話してみる' : '話してみよう';
  const micSub = mic.listening ? (mic.phase === 'thinking' ? '' : mic.phase === 'hearing' ? '聞こえています…' : 'きいています…') : ((typeInstead && mic.supported && !offerTyping(0, mic.code) ? TYPING_FALLBACK : micTrouble(mic.supported ? mic.code : 'unsupported')) ?? (placeholder ? `例「${exampleOf(placeholder)}」` : ''));
  const kbButton = !typing && (
    <button
      type="button"
      onClick={() => {
        if (kbNoticeSeen()) return setTyping(true);
        setNotice(true);
      }}
      className={`absolute bottom-0 right-0 p-1.5 text-lg ${light ? 'text-slate-300' : 'text-white/40'}`}
      aria-label="声が出せない時だけ、文字で"
    >
      <LineIcon id="keyboard" className="h-5 w-5" />
    </button>
  );

  if (steady && bare) {
    const status = mic.listening ? micSub : (typeInstead && mic.supported && !offerTyping(0, mic.code) ? TYPING_FALLBACK : micTrouble(mic.supported ? mic.code : 'unsupported')) ?? '';
    return (
      // R28 playtest (client 2026-11-30): only the words, the send key and the three keys take a touch — the block's own
      // empty box (≈ 260 px high, the whole width) never does, so a key placed just above it (the look's 〔この姿にする〕 on
      // a short screen) is never covered by an invisible layer
      <div className="pointer-events-none relative flex flex-col items-center voice-magic" data-testid="voice-answer">
        <div className="pointer-events-none relative h-[7.5rem] w-full shrink-0">
          <div
            ref={wordsBox}
            className="pointer-events-auto absolute inset-x-0 bottom-0 flex flex-col items-center"
            data-testid="voice-words"
            onPointerDownCapture={tapGuard.arm}
            onPointerUpCapture={tapGuard.arm}
            onClickCapture={tapGuard.arm}
          >
            {recordNote && <p className={`mb-1 text-center text-[11px] ${sub}`} data-testid="mic-record-notice">{RECORD_NOTICE_POLITE}</p>}
            {heardWords}
            {under}
          </div>
        </div>
        {/* the mic in the middle, a small key at each side: three fixed widths, so nothing moves it */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-center" data-testid="voice-mic-bar">
          <div className="flex justify-end pr-5 [&>*]:pointer-events-auto">{beside}</div>
          <div className="pointer-events-auto">{micButton}</div>
          <div className="flex justify-start pl-5 [&>*]:pointer-events-auto">
            <button
              type="button"
              onClick={() => setTyping(!typing)}
              aria-label={typing ? '文字の入力をとじる' : '文字で入れる'}
              aria-pressed={typing}
              data-testid="voice-keyboard"
              className={`grid h-11 w-11 place-items-center rounded-full border ${typing ? 'border-amber-200/80 bg-amber-200/15 text-amber-100' : 'border-white/25 bg-black/35 text-white/60'}`}
            >
              <LineIcon id="keyboard" className="h-5 w-5" />
            </button>
          </div>
        </div>
        {/* one fixed place under the mic (24 px): the dots while the words are being written, then the status line */}
        <div className="flex h-[24px] w-full flex-col items-center justify-end">
          {transcribing && <SpeakingDots className="h-[8px] items-end gap-1" dot="h-[5px] w-[5px] bg-amber-100/85" testId="voice-transcribing" />}
          <p className={`h-[16px] w-full truncate text-center text-[11px] leading-[16px] ${sub}`}>{status}</p>
        </div>
      </div>
    );
  }

  if (steady)
    return (
      <div className={`relative flex flex-col items-center ${light ? '' : 'voice-magic'}`} data-testid="voice-answer">
        {/* the heard words' own place, kept even while empty: they (and the notes, the typing field) grow upwards from
            its bottom, over what is above if they run long, and never move the mic */}
        <div className="relative h-[6.75rem] w-full shrink-0">
          <div
            ref={wordsBox}
            className="absolute inset-x-0 bottom-0 flex flex-col items-center"
            data-testid="voice-words"
            onPointerDownCapture={tapGuard.arm}
            onPointerUpCapture={tapGuard.arm}
            onClickCapture={tapGuard.arm}
          >
            {noticeBox}
            {notes}
            {heardWords}
          </div>
        </div>
        {micButton}
        <p className={`mt-2 h-[22px] truncate text-[15px] font-black leading-[22px] ${light ? 'text-amber-700' : 'text-amber-100'}`}>{micWords}</p>
        <p className={`mt-0.5 line-clamp-2 h-[33px] w-full text-center text-[11px] leading-[16.5px] ${sub}`}>{micSub}</p>
        {kbButton}
      </div>
    );

  return (
    <div className={`relative flex flex-col items-center ${light ? '' : 'voice-magic'}`}>
      {/* what was heard (tap ⌨ to touch it up by hand); client 2026-11-27: the dark (story) field's mystical look is `.voice-magic` in globals.css */}
      <div ref={wordsBox} className="w-full" onPointerDownCapture={tapGuard.arm} onPointerUpCapture={tapGuard.arm}>
        {heardWords}
      </div>
      {micButton}
      <p className={`mt-2 text-[15px] font-black ${light ? 'text-amber-700' : 'text-amber-100'}`}>{micWords}</p>
      <p className={`mt-0.5 text-center text-[11px] ${sub}`}>{micSub}</p>
      {notes}
      {/* the emergency exit: only when you cannot speak */}
      {kbButton}
      {noticeBox}
    </div>
  );
}

const panel = 'pb-safe absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black via-black/85 to-transparent px-6 pt-20';
const gold =
  'w-full rounded-full border border-amber-200/80 bg-gradient-to-b from-amber-200/25 to-amber-500/10 py-3.5 text-lg tracking-widest text-amber-50 shadow-[0_0_24px_rgba(255,210,130,0.25)] disabled:opacity-40';
const plain = 'w-full rounded-full border border-white/30 bg-black/40 py-3 text-[15px] tracking-widest text-white/85';

// --- Day 1: age -------------------------------------------------------------------------------------
/** 「太陽をまわった回数」: answer (saved) or 「言わない」. */
export function AgeInput({ onAnswer, onSkip }: { onAnswer: (age: string) => void; onSkip: () => void }) {
  const [v, setV] = useState('');
  const n = v.replace(/[^0-9０-９]/g, '').replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  return (
    <div className={panel}>
      <div className="mx-auto mb-8 flex max-w-sm animate-[fadeUp_0.6s_ease-out] flex-col gap-3">
        <VoiceField textFirst value={v} onChange={setV} placeholder="太陽をまわった回数" maxLength={8} />
        <button className={gold} disabled={!n || Number(n) > 150} onClick={() => onAnswer(String(Number(n)))}>
          答える
        </button>
        <button className={plain} onClick={onSkip}>
          言わない
        </button>
      </div>
    </div>
  );
}

// --- Day 2: the NEO name ---------------------------------------------------------------------------
/** Names are written in hiragana, katakana or English letters (client decision 2026-10-16: the voices read them right). */
export function NameRule({ value }: { value: string }) {
  const bad = !!value.trim() && !nameCharsOk(value);
  return <p className={`w-full text-center text-xs ${bad ? 'text-amber-200' : 'text-white/55'}`}>{bad ? 'ひらがな・カタカナ・英語で入れてね' : 'ひらがな・カタカナ・英語で'}</p>;
}

export function NeoNameInput({ placeholder, submit, onSubmit }: { placeholder: string; submit: string; onSubmit: (name: string) => Promise<void> }) {
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const go = async () => {
    const n = v.trim();
    if (!n || !nameCharsOk(n)) return;
    setBusy(true);
    setErr(null);
    try {
      await onSubmit(n);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };
  return (
    <div className={panel}>
      <div className="mx-auto mb-8 flex max-w-sm animate-[fadeUp_0.6s_ease-out] flex-col gap-3">
        <VoiceField textFirst value={v} onChange={setV} placeholder={placeholder} />
        <button className={gold} disabled={!v.trim() || !nameCharsOk(v) || busy} onClick={go}>
          {busy ? '……' : submit}
        </button>
        <NameRule value={v} />
        <p className="text-center text-xs text-white/50">名前は、あとでいつでも変えられます</p>
        {err && <p className="text-center text-sm text-rose-300">{err}</p>}
      </div>
    </div>
  );
}

// --- the riddle cards and the book -----------------------------------------------------------------
/** The eight seals of the riddle book. `answer` appears once the riddle is solved. */
export const SEALS: Record<number, { q: string; answer?: string }> = {
  1: { q: 'oboloとは', answer: 'oboloは、町の名前。DJの町' },
  2: { q: 'Obolo Orderは全員……', answer: 'DJ' },
  3: { q: '結社の目的とは' },
  4: { q: 'Obolo Orderの敵は……', answer: 'ナガレ' },
  6: { q: 'OBOLONは……' },
  7: { q: 'コスモスは' },
  8: { q: '宝は' },
};
/** Cards whose words appear on Day 1. */
export const DAY1_SEALS = [1, 7, 8];
/** The words on the riddle cards by the journey day you are on (2 on Saturn, 3 on Jupiter, 6 on Mercury). */
export function knownSealsOn(_day: number): number[] {
  // the simple version has no riddles (M-R198: one mystery only, 「oboloとは何か」): the riddle book never shows
  return [];
}
/** No riddle answers either (M-R198). */
export function solvedSealsOn(_day: number, _ordered = true): number[] {
  return [];
}

function Card({ n, lit, size = 64, style }: { n: number; lit: boolean; size?: number; style?: React.CSSProperties }) {
  return (
    <div
      className={`absolute flex flex-col items-center justify-center rounded-md border text-center transition-all duration-700 ${lit ? 'border-amber-200 bg-gradient-to-b from-amber-200/40 to-amber-600/20 shadow-[0_0_24px_rgba(255,214,140,0.8)]' : 'border-amber-200/50 bg-amber-100/10 shadow-[0_0_12px_rgba(255,214,140,0.35)]'}`}
      style={{ width: size, height: size * 1.45, ...style }}
    >
      <span className="text-[11px] text-amber-200/80">{n}</span>
      {lit && <span className="mt-1 px-1 text-[11px] leading-tight text-amber-50 [word-break:keep-all]">{SEALS[n]?.q}</span>}
    </div>
  );
}

/**
 * Day 1: the cards rise one by one in a circle behind MONBAN (all blank), then 1・7・8 get their words,
 * then they turn into light and are drawn into an old leather book. Tap to continue at the end.
 */
export function RiddleCards({ onDone }: { onDone: () => void }) {
  const [shown, setShown] = useState(0);
  const [lit, setLit] = useState(false);
  const [book, setBook] = useState(false);
  useEffect(() => {
    const ts: ReturnType<typeof setTimeout>[] = [];
    for (let k = 1; k <= 8; k++) ts.push(setTimeout(() => setShown(k), 350 * k));
    ts.push(setTimeout(() => setLit(true), 350 * 8 + 700));
    return () => ts.forEach(clearTimeout);
  }, []);
  const R = 'min(34vw, 150px)';
  return (
    <button className="absolute inset-0 z-[12] flex items-center justify-center bg-black/35" onClick={() => (book ? onDone() : lit && setBook(true))}>
      <div className="relative" style={{ width: 0, height: 0, top: '-8vh' }}>
        {Array.from({ length: 8 }, (_, k) => {
          const n = k + 1;
          const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
          return (
            <Card
              key={n}
              n={n}
              lit={lit && DAY1_SEALS.includes(n)}
              style={{
                left: book ? -32 : `calc(${Math.cos(a).toFixed(3)} * ${R} - 32px)`,
                top: book ? -46 : `calc(${Math.sin(a).toFixed(3)} * ${R} - 46px)`,
                opacity: k < shown && !book ? 1 : 0,
                transform: book ? 'scale(0.2)' : 'scale(1)',
              }}
            />
          );
        })}
        {book && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src="/onboarding/s/book.jpg" alt="" className="absolute -left-[28vw] -top-[22vh] w-[56vw] max-w-[260px] animate-[fadeUp_0.8s_ease-out] rounded-3xl shadow-[0_0_60px_rgba(255,214,140,0.5)] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_72%)]" />
        )}
      </div>
      {(lit || book) && <span className="pb-safe absolute bottom-6 left-1/2 -translate-x-1/2 animate-pulse text-xs tracking-widest text-white/60">TAP</span>}
    </button>
  );
}

/** The riddle book: eight seals; known ones show their words (and the answer once solved). */
export function RiddleBook({ known, solved, fresh, onClose }: { known: number[]; solved: number[]; fresh?: number; onClose: () => void }) {
  const [reveal, setReveal] = useState(fresh === undefined);
  useEffect(() => {
    if (fresh === undefined) return;
    const t = setTimeout(() => setReveal(true), 1400);
    return () => clearTimeout(t);
  }, [fresh]);
  return (
    <button className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-black/80 px-5 backdrop-blur-sm" onClick={() => reveal && onClose()}>
      <p className="mb-4 text-sm tracking-[0.5em] text-amber-200/80">謎の書</p>
      <div className="grid w-full max-w-sm animate-[fadeUp_0.6s_ease-out] grid-cols-2 gap-3 rounded-3xl border border-amber-200/30 bg-[radial-gradient(ellipse_at_top,#3a2614_0%,#160d06_80%)] p-4 shadow-[0_0_60px_rgba(255,200,120,0.2)]">
        {Array.from({ length: 8 }, (_, k) => {
          const n = k + 1;
          const isFresh = n === fresh;
          const has = known.includes(n) && (!isFresh || reveal);
          const ans = solved.includes(n) && (!isFresh || reveal) ? SEALS[n]?.answer : undefined;
          return (
            <div
              key={n}
              className={`relative flex min-h-24 flex-col items-center justify-center rounded-2xl border px-2 py-3 text-center transition-all duration-1000 ${has ? 'border-amber-200/70 bg-amber-200/10' : 'border-amber-200/15 bg-black/30'} ${isFresh ? 'shadow-[0_0_30px_rgba(255,214,140,0.7)]' : ''}`}
            >
              <span className="absolute left-2 top-1.5 text-[10px] text-amber-200/60">札 {n}</span>
              {has ? <span className="text-sm leading-snug text-amber-50 [word-break:keep-all]">{SEALS[n]?.q}</span> : <span className="text-xs text-white/20">　</span>}
              {ans && <span className="mt-1 animate-[fadeUp_1s_ease-out] text-lg font-bold tracking-widest text-amber-200">{ans}</span>}
            </div>
          );
        })}
      </div>
      <p className="mt-4 max-w-xs text-center text-[11px] leading-relaxed text-white/50">残りの札は旅の中で文字が浮かび、答えは旅を進めると読めるようになります</p>
      <span className="pb-safe mt-4 text-xs tracking-widest text-white/50">{fresh === undefined ? 'とじる' : 'TAP'}</span>
    </button>
  );
}

/** The small book button (top left) once the riddle book is in your hands. */
export function BookButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="pt-safe absolute left-3 top-3 z-40">
      <IconButton icon="book" label="謎の書をひらく" onClick={onClick} />
    </div>
  );
}

// --- the space ticket ------------------------------------------------------------------------------
export const STAMPS = [
  { id: 'saturn', label: '土星', icon: '🪐' },
  { id: 'jupiter', label: '木星', icon: '🌳' },
  { id: 'mercury', label: '水星', icon: '🌊' },
  { id: 'mars', label: '火星', icon: '🎬' },
  // draft 21 (M-R124): Venus joins the first journey — its slot floats up at the end of Mars
  { id: 'venus', label: '金星', icon: '🎤' },
  // M-R343: eight slots — the outer planets of days 8–10 are stamped on arrival
  { id: 'pluto', label: '冥王星', icon: '📖' },
  { id: 'neptune', label: '海王星', icon: '🎮' },
  { id: 'uranus', label: '天王星', icon: '🎁' },
] as const;
export type StampId = (typeof STAMPS)[number]['id'];
/** The stamps you have by the journey day you are on (a planet's stamp is yours from the day after it: Saturn 4 … Uranus 11). */
export function stampsOn(day: number): StampId[] {
  return STAMPS.filter((_, k) => day >= 4 + k).map((s) => s.id);
}

/**
 * The tour ticket (M-R18): the ticket picture with four star-shaped stamp slots — Saturn, Jupiter,
 * Mercury, Mars (+ Venus, draft 21). `fresh` stamps one now; `flip` turns to the back: the star map, the
 * four planets joined by a gold line running on to Venus, and Pluto, Neptune, Uranus with a lock, with
 * the Mars Theater's curtain by Mars (M-R188, M-R203).
 * M-R341: the three outer planets are days 8–10 of the first journey — no 『Obolo Orderのみ』 over them any more; a lock
 * comes off on the morning of its day (`unlock`: that planet's, the ones before it already open; 'all': every star gold
 * and the line through all eight, the Eclipse day).
 */
export const OUTER_ORDER = ['pluto', 'neptune', 'uranus'] as const;
/** which outer planets the star map shows open, and the one whose lock comes off now */
export function ticketOpen(unlock: 'pluto' | 'neptune' | 'uranus' | 'all' | undefined): { open: string[]; fresh: string | null } {
  if (!unlock) return { open: [], fresh: null };
  if (unlock === 'all') return { open: [...OUTER_ORDER], fresh: null };
  return { open: OUTER_ORDER.slice(0, OUTER_ORDER.indexOf(unlock) + 1), fresh: unlock };
}
export function TicketCard({ stamps, fresh, flip, member = false, unlock, onDone }: { stamps: StampId[]; fresh?: StampId; flip?: boolean; /** Obolo Order already (joined early): the Mars Theater's curtain is open */ member?: boolean; unlock?: 'pluto' | 'neptune' | 'uranus' | 'all'; onDone: () => void }) {
  const outer = ticketOpen(unlock);
  const [pressed, setPressed] = useState(!fresh);
  const [back, setBack] = useState(false);
  useEffect(() => {
    const ts = [setTimeout(() => setPressed(true), 700)];
    if (flip) ts.push(setTimeout(() => setBack(true), 2200));
    return () => ts.forEach(clearTimeout);
  }, [flip]);
  const has = (id: StampId) => stamps.includes(id) || (id === fresh && pressed);
  return (
    <button className="absolute inset-0 z-[12]" onClick={onDone}>
      <TicketArt stamped={has} fresh={fresh} pressed={pressed} />
      <div className={`absolute inset-0 flex items-center justify-center bg-black/70 px-6 transition-opacity duration-1000 ${back ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
        <div className="relative aspect-square w-[min(78vw,320px)]">
          {/* back: the star map */}
          <div className="absolute inset-0 rounded-2xl border border-amber-200/70 bg-[radial-gradient(ellipse_at_center,#1d1640_0%,#07060d_80%)] p-4">
            <svg viewBox="0 0 300 300" className="h-full w-full" aria-hidden>
              <polyline points="40,230 95,180 150,200 205,150" fill="none" stroke="#fcd34d" strokeWidth="2" />
              <line x1="205" y1="150" x2="235" y2="95" stroke="#fcd34d" strokeWidth="1.2" strokeDasharray="2 3" className="animate-pulse" />
              {[
                [40, 230, '土星'],
                [95, 180, '木星'],
                [150, 200, '水星'],
                [205, 150, '火星'],
              ].map(([x, y, t]) => (
                <g key={String(t)}>
                  <circle cx={Number(x)} cy={Number(y)} r="9" fill="#fcd34d" />
                  <text x={Number(x)} y={Number(y) + 24} textAnchor="middle" fontSize="11" fill="#fde68a">
                    {t}
                  </text>
                </g>
              ))}
              <g>
                <circle cx="235" cy="95" r="9" fill="none" stroke="#fcd34d" strokeWidth="1.5" className="animate-pulse" />
                <text x="235" y="119" textAnchor="middle" fontSize="11" fill="#fde68a">
                  金星
                </text>
              </g>
              {/* the Mars Theater (M-R203): a small gold curtain by Mars, locked until Obolo Order */}
              <g opacity={member ? 1 : 0.8}>
                <path d="M232 168 h22 v18 h-22z" fill="#7f1d1d" stroke="#fcd34d" strokeWidth="1" />
                <path d="M232 168 q5 9 0 18 M254 168 q-5 9 0 18" fill="none" stroke="#fcd34d" strokeWidth="1" />
                <LineIcon id={member ? 'unlock' : 'lock'} x="238" y="172" width="10" height="10" className="text-amber-200" strokeWidth={2} />
                <text x="243" y="200" textAnchor="middle" fontSize="9" fill="#fde68a">
                  火星シアター
                </text>
              </g>
              {/* M-R341: the gold line runs on through the outer planets that are open (Venus → Pluto → Neptune → Uranus) */}
              {outer.open.length > 0 && (
                <polyline
                  points={['235,95', ...(['pluto', 'neptune', 'uranus'] as const).filter((k) => outer.open.includes(k)).map((k) => ({ pluto: '245,50', neptune: '95,95', uranus: '170,70' })[k])].join(' ')}
                  fill="none"
                  stroke="#fcd34d"
                  strokeWidth="1.4"
                  opacity=".85"
                />
              )}
              {(
                [
                  [170, 70, '天王星', 'uranus'],
                  [95, 95, '海王星', 'neptune'],
                  [245, 50, '冥王星', 'pluto'],
                ] as const
              ).map(([x, y, t, k]) => {
                const open = outer.open.includes(k);
                return (
                  <g key={t} opacity={open ? 1 : 0.75} data-testid={`ticket-${k}`} data-open={open ? '1' : '0'}>
                    {open ? (
                      <circle cx={x} cy={y} r="9" fill="#fcd34d" className={outer.fresh === k ? 'animate-pulse' : undefined} />
                    ) : (
                      <>
                        <circle cx={x} cy={y} r="9" fill="none" stroke="#a5b4fc" strokeDasharray="3 3" />
                        <LineIcon id="lock" x={x - 5} y={y - 5} width="10" height="10" className="text-indigo-200" strokeWidth={2} />
                      </>
                    )}
                    <text x={x} y={y + 24} textAnchor="middle" fontSize="11" fill={open ? '#fde68a' : '#c7d2fe'}>
                      {t}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
      <span className="pb-safe absolute bottom-6 left-1/2 -translate-x-1/2 text-xs tracking-widest text-white/50">TAP</span>
    </button>
  );
}

// --- Bluena's square screen -------------------------------------------------------------------------
/** The square screen Bluena projects on a wall: MONBAN at the HQ gate (motion 9, looping, muted). */
export function BluenaScreen({ open, image }: { open: boolean; /** M-R352: a planet on the workshop's wall (its still) instead of MONBAN */ image?: string }) {
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    if (open) setMounted(true);
    else {
      const t = setTimeout(() => setMounted(false), 500);
      return () => clearTimeout(t);
    }
  }, [open]);
  if (!mounted) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[calc(10svh+env(safe-area-inset-top))] z-[4] flex justify-center">
      <div
        className={`relative aspect-square w-[min(64vw,40svh)] overflow-hidden rounded-sm border border-sky-200/70 bg-black shadow-[0_0_50px_rgba(120,190,255,0.55)] transition-all duration-500 ${open ? 'scale-100 opacity-100' : 'scale-y-0 opacity-0'}`}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={stillUrl(image)} alt="" className="h-full w-full object-cover" />
        ) : (
          <video src={motionUrl('9-l')} poster="/onboarding/s/monban-screen.jpg" className="h-full w-full object-cover object-[50%_30%]" autoPlay loop muted playsInline />
        )}
        <span className="absolute inset-0 bg-[repeating-linear-gradient(0deg,rgba(150,210,255,0.08)_0px,rgba(150,210,255,0.08)_1px,transparent_1px,transparent_3px)]" />
        <span className="absolute inset-0 bg-sky-300/10 mix-blend-screen" />
      </div>
    </div>
  );
}

// --- Saturn: kororins --------------------------------------------------------------------------------
/** A kororin: a talking takoyaki, with a face picture when given. */
export function Takoyaki({ face, size, speaking = false, hue = 28 }: { face?: string | null; size: number; speaking?: boolean; hue?: number }) {
  return (
    <span className={`relative inline-block ${speaking ? 'animate-[wobble_0.6s_ease-in-out_infinite]' : ''}`} style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        <defs>
          <radialGradient id={`tk${hue}`} cx="38%" cy="32%" r="72%">
            <stop offset="0" stopColor={`hsl(${hue} 85% 72%)`} />
            <stop offset=".6" stopColor={`hsl(${hue} 70% 45%)`} />
            <stop offset="1" stopColor={`hsl(${hue - 8} 70% 28%)`} />
          </radialGradient>
        </defs>
        <ellipse cx="50" cy="95" rx="28" ry="4" fill="#000" opacity=".25" />
        <circle cx="50" cy="52" r="42" fill={`url(#tk${hue})`} />
        {/* sauce, mayo and aonori */}
        <path d="M14 42 Q30 20 50 22 Q72 20 86 42 Q78 34 66 38 Q56 30 46 36 Q34 30 24 40 Q18 38 14 42Z" fill="#4a230d" opacity=".9" />
        <path d="M22 36 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6" fill="none" stroke="#fff6d8" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="34" cy="26" r="1.6" fill="#3f8a3a" />
        <circle cx="58" cy="24" r="1.4" fill="#3f8a3a" />
        <circle cx="70" cy="32" r="1.5" fill="#3f8a3a" />
        {!face && (
          <>
            <ellipse cx="38" cy="58" rx="4" ry="5.5" fill="#2a1406" />
            <ellipse cx="62" cy="58" rx="4" ry="5.5" fill="#2a1406" />
            <circle cx="39.5" cy="56" r="1.4" fill="#fff" />
            <circle cx="63.5" cy="56" r="1.4" fill="#fff" />
            {speaking ? <ellipse cx="50" cy="70" rx="5" ry="4" fill="#2a1406" /> : <path d="M44 68 q3 3 6 0 q3 3 6 0" fill="none" stroke="#2a1406" strokeWidth="2" strokeLinecap="round" />}
          </>
        )}
      </svg>
      {face && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={face} alt="" className="absolute rounded-full border-2 border-[#fff6d8]/80 object-cover" style={{ width: size * 0.5, height: size * 0.5, left: size * 0.25, top: size * 0.4 }} />
      )}
    </span>
  );
}

/** Picture effects over the background: the sky ring of kororins, KIMORIN⭐︎'s kororin. */
export function FxLayer({ fx, bati }: { fx: PictureFx | null; /** {bati}'s name (the banner of 'card-button') */ bati?: string }) {
  if (!fx) return null;
  if (fx === 'shell-egg') return <ShellEggFx />;
  if (fx === 'card-button') return <CardButtonFx bati={bati} />;
  if (fx.startsWith('grown-egg'))
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[26svh] z-[3] flex justify-center">
        <SmallEgg growth={1} size={120} ready light={fx === 'grown-egg-choose' ? 'alt' : fx === 'grown-egg-moon' ? 'moon' : fx === 'grown-egg-sun' ? 'sun' : undefined} />
      </div>
    );
  if (fx === 'kimorin-kororin')
    return (
      <div className="pointer-events-none absolute inset-x-0 top-[30svh] z-[3] flex animate-[fadeUp_0.5s_ease-out] justify-center">
        <span className="animate-[bob_2.4s_ease-in-out_infinite]">
          <Takoyaki face={spriteUrl('kimorin-face')} size={190} />
        </span>
      </div>
    );
  const N = 14;
  return (
    <div className="pointer-events-none absolute inset-0 z-[3] overflow-hidden" aria-hidden>
      {/* the ring: kororins orbiting on a tilted ellipse in the sky */}
      <div className="absolute left-1/2 top-[24svh] h-0 w-0">
        {Array.from({ length: N }, (_, k) => (
          <span key={k} className="absolute" style={{ animation: `kororinOrbit 22s linear infinite`, animationDelay: `${(-22 * k) / N}s` }}>
            <span className="block -translate-x-1/2 -translate-y-1/2">
              <Takoyaki size={34 + (k % 3) * 8} hue={18 + ((k * 13) % 30)} />
            </span>
          </span>
        ))}
      </div>
      {(fx === 'ring-drop' || fx === 'ring-star') && (
        <div className="absolute bottom-[34svh] left-1/2 -translate-x-1/2 animate-[kororinDrop_1.2s_cubic-bezier(.3,1.4,.6,1)]">
          <Takoyaki size={96} hue={24} speaking={fx === 'ring-drop'} />
          {fx === 'ring-star' && <span className="absolute -right-4 -top-5 animate-[fadeUp_0.4s_ease-out] text-4xl text-amber-300 drop-shadow-[0_0_14px_rgba(255,214,120,0.9)]">★</span>}
        </div>
      )}
    </div>
  );
}

// --- the day stops ------------------------------------------------------------------------------------
/** 「やめておく」: the day ends here; the next visit starts again from the same question. */
export function PauseScreen() {
  return (
    <div className="absolute inset-0 z-[70] flex animate-[fadeUp_1.2s_ease-out] flex-col items-center justify-center gap-4 bg-black px-8 text-center">
      <span className="h-3 w-3 rounded-full bg-amber-100 shadow-[0_0_40px_12px_rgba(255,214,140,0.45)]" />
      <p className="mt-4 text-lg tracking-[0.3em] text-amber-100">今日は、ここまで</p>
      <p className="text-sm leading-relaxed text-white/60">次に開くと、さっきの選択から続きます</p>
    </div>
  );
}

/** SYS-S001 (M-R360): {bati}'s line when the day's 88 minutes are over (no MONBAN on Bluena's screen any more) */
export const TIME_UP_LINE = '今日は、ここまでだね。また明日！';
/**
 * SYS-S001's 〔画面〕 after the 88 minutes (the script's words, 31e9f357): the day's time is over, tomorrow goes on from
 * this scene; the Moon workshop and Bluena stay open — but the day's new kind of work waits until tomorrow (⑥, M-R349)
 */
export const TIME_UP_WORDS = ['今日の星への門の時間は終わりです', '次の日は、この場面の続きから', '月の工房とBluenaは、いつでも使えます。ただし、その日の新しい作品は、また明日'] as const;
export function TimeUpWords() {
  return (
    <>
      <p className="text-lg tracking-[0.2em] text-amber-100">{TIME_UP_WORDS[0]}</p>
      <p className="text-sm text-white/60">{TIME_UP_WORDS[1]}</p>
      <p className="max-w-xs text-xs leading-relaxed text-white/50">{TIME_UP_WORDS[2]}</p>
    </>
  );
}

/**
 * SYS-S001 (M-R360 + addendum): the day's space time passed 88 minutes. {bati} says 「今日は、ここまでだね。また明日！」 and
 * goes back into the blue light over Bluena (through the gate, to the Moon); the scene dissolves into motes and {neo} is
 * back in the Moon temple; then the screen's words (tomorrow continues from here).
 */
export function TimeUpOverlay({ muted, onDone, batiName = 'バティ' }: { muted: boolean; onDone: () => void; batiName?: string }) {
  const [stage, setStage] = useState<'beep' | 'line' | 'closed'>('beep');
  useEffect(() => {
    playSfx('sparkle', muted);
    const t = setTimeout(() => setStage('line'), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="absolute inset-0 z-[80] bg-black/60">
      {stage === 'line' && (
        <button className="absolute inset-0 flex items-end justify-center" onClick={() => setStage('closed')}>
          <Line who={batiName}>{TIME_UP_LINE}</Line>
        </button>
      )}
      {stage === 'closed' && (
        <button className="absolute inset-0 flex animate-[fadeUp_0.8s_ease-out] flex-col items-center justify-center gap-3 bg-black px-8 text-center" onClick={onDone}>
          <TimeUpWords />
        </button>
      )}
    </div>
  );
}

function Line({ who, children }: { who: string; children: ReactNode }) {
  return (
    <div className="pb-safe w-full bg-gradient-to-t from-black via-black/80 to-transparent px-4 pt-16">
      <div className="relative mx-auto mb-6 min-h-28 w-full max-w-xl rounded-2xl border border-amber-200/35 bg-black/60 px-5 pb-6 pt-7 text-left backdrop-blur-md">
        <span className="absolute -top-3.5 left-5 rounded-full border border-amber-200/50 bg-black px-3 py-0.5 text-xs font-bold tracking-[0.25em] text-amber-200">{who}</span>
        <p className="whitespace-pre-wrap text-[17px] leading-relaxed">{children}</p>
      </div>
    </div>
  );
}

/**
 * D04-S007 (M-R366): the Moon home's top bar as it will be after the day — the {bati}・ダチ banner, and at its right the
 * small オボロカード button glinting (it is the real button there: components/dachi/CardScan CardScanButton).
 */
function CardButtonFx({ bati }: { bati?: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[30] flex animate-[fadeIn_0.6s_ease-out] justify-center" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 60px)' }} data-testid="fx-card-button" aria-hidden>
      <div className="flex items-center">
        <div className="flex h-[28px] items-stretch rounded-full border border-[rgba(210,220,255,.22)] bg-[rgba(10,14,44,.55)] p-[2px] backdrop-blur-[10px]">
          <span className="flex min-w-[64px] items-center justify-center rounded-full px-3 text-[12px] font-bold tracking-[0.06em] text-[#dfe4ff]/80">ダチ</span>
          <span className="flex min-w-[64px] items-center justify-center rounded-full bg-[rgba(223,230,255,.92)] px-3 text-[12px] font-bold tracking-[0.06em] text-[#070b24]">{bati || 'バティ'}</span>
        </div>
        <span className="card-glint relative ml-2 grid h-[28px] w-[24px] place-items-center rounded-[6px]">
          <CardGlyph />
          <span className="absolute -inset-3 animate-ping rounded-full border border-amber-200/60" />
        </span>
      </div>
    </div>
  );
}
