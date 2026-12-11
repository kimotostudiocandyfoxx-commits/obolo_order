'use client';

import { SigilKeysButton, SigilMicSmall } from '@/components/dachi/ChatDock';
import { MoonMic, SigilMicGlyph, StopGlyph } from '@/components/dachi/MoonMic';
import { phraseBreaks } from '@/lib/story/phrases';
import { fastTap } from '@/lib/story/fastTap';
import { useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { MicAllowed } from '@/components/onboarding/StoryExtras';
import { useDictation } from '@/lib/useDictation';
import { RECORD_NOTICE_POLITE } from '@/lib/mic/core';
import { useRecordNotice } from '@/lib/mic/useRecordNotice';
import { useHint } from './parts';
import { SpeakingDots } from './SpeakingDots';
import { NAME_READING_MAX, hasKanji, toKatakana } from '@obolo/shared';

/**
 * The story as a chat (client decision 2026-10-19: 「チャット形式」 is the main axis — it speaks to 15–20 year
 * olds). The scene stays full-screen behind; the conversation stacks up from the bottom like a messenger
 * thread: the characters on the left with their faces, your own words on the right, the place's signals in
 * the middle. A new line types in after a moment of "…", older lines fade upwards. What you can say comes
 * up as reply suggestions; a name is typed in the message bar. Everything stays small and quiet (UI 19):
 * tap anywhere to go on, nothing but the art while a scene plays.
 */

export type ChatEntry =
  | { id: string; kind: 'them'; who: string; name: string; text: string; avatar?: Avatar }
  | { id: string; kind: 'me'; text: string; action?: boolean }
  | { id: string; kind: 'sys'; text: string };

export interface Avatar {
  src: string;
  /** object-position of the face in the picture */
  pos?: string;
  /** how far the picture is zoomed in to show the face */
  zoom?: number;
  /** the picture is a full scene (dark background) rather than a cut-out */
  dark?: boolean;
}

/** every word of the story in Mincho (client 2026-10-20) */
const SERIF = '"Shippori Mincho", "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const SANS = SERIF;

/** The live state of the newest line (typing / revealed), so a tap can finish it first. */
export interface ChatReveal {
  done: boolean;
  finish: () => void;
}

export function ChatLog({
  entries,
  talking,
  reveal,
  bottom,
  live,
  closeUp = false,
}: {
  /**
   * the speaker stands in close-up behind (the cinema of days 1–2, review of M-R251): the premium bubbles — no round
   * face beside them (the face is the screen), the newest line alone in dark glass with a gold rule and a name plate,
   * the one before it faded out above
   */
  closeUp?: boolean;
  entries: ChatEntry[];
  /** the newest speaker's voice is playing */
  talking: boolean;
  reveal: React.MutableRefObject<ChatReveal>;
  /** room left at the bottom for the replies / message bar (px) */
  bottom: number;
  /** the newest line is the one being read now (shows the tap mark when it is done) */
  live: boolean;
}) {
  // three bubbles at most; the older ones fade and shrink fast so they don't sit over the standing pictures (story chat, 2026-10-26)
  const shown = entries.slice(closeUp ? -2 : -3);
  const last = shown[shown.length - 1];
  // the typing state belongs to the newest line only: a caption or a reply on top leaves nothing to finish
  if (last?.kind !== 'them') reveal.current = { done: true, finish: () => undefined };
  return (
    // fades in with the shade under it (QA 11 R35: the gradient popped in)
    <div
      className="pointer-events-none absolute inset-x-0 z-[11] flex flex-col justify-end px-3.5 animate-[chatShade_0.45s_ease-out]"
      style={{
        bottom: `calc(${bottom}px + env(safe-area-inset-bottom))`,
        top: '18%',
        fontFamily: SANS,
        background: 'linear-gradient(to top, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.28) 45%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to top, #000 0%, #000 62%, transparent 100%)',
        maskImage: 'linear-gradient(to top, #000 0%, #000 62%, transparent 100%)',
      }}
    >
      <div className={`mx-auto flex w-full max-w-md flex-col ${closeUp ? 'gap-6' : 'gap-2.5'}`}>
        {shown.map((e, k) => {
          const age = shown.length - 1 - k;
          const prev = shown[k - 1];
          const grouped = e.kind === 'them' && prev?.kind === 'them' && prev.who === e.who;
          return (
            <div key={e.id} style={{ opacity: age === 0 ? 1 : closeUp ? 0.28 : age === 1 ? 0.5 : 0.22, transform: age ? `scale(${age === 1 ? 0.95 : 0.9})` : undefined, transformOrigin: e.kind === 'me' ? 'bottom right' : 'bottom left', transition: 'opacity 400ms ease, transform 400ms ease' }}>
              {e.kind === 'sys' ? (
                <SysLine text={e.text} />
              ) : e.kind === 'me' ? (
                <MyLine text={e.text} action={e.action} />
              ) : (
                closeUp ? (
                  <PremiumLine entry={e} fresh={e === last} reveal={e === last ? reveal : null} live={live && e === last} />
                ) : (
                  <TheirLine entry={e} grouped={grouped} fresh={e === last} talking={talking && e === last} reveal={e === last ? reveal : null} live={live && e === last} />
                )
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SysLine({ text }: { text: string }) {
  return (
    <div className="flex animate-[chatIn_0.6s_cubic-bezier(.2,.8,.2,1)_both] items-center justify-center gap-3 py-1.5">
      <span className="h-px w-10 bg-gradient-to-r from-transparent to-amber-200/50" />
      <p className="whitespace-pre-line text-center text-[12.5px] tracking-[0.28em] text-amber-100/90 drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)]" style={{ fontFamily: SERIF }}>
        {text}
      </p>
      <span className="h-px w-10 bg-gradient-to-l from-transparent to-amber-200/50" />
    </div>
  );
}

function MyLine({ text, action }: { text: string; action?: boolean }) {
  return (
    <div className="flex animate-[chatInR_0.38s_cubic-bezier(.2,.8,.2,1)_both] justify-end pl-14">
      {action ? (
        <p className="rounded-full border border-amber-200/50 bg-black/35 px-3.5 py-1.5 text-[13px] tracking-wider text-amber-100 backdrop-blur-md">{text}</p>
      ) : (
        <p
          className="max-w-[78%] whitespace-pre-line rounded-[18px] rounded-tr-[5px] px-3.5 py-2 text-[15px] font-medium leading-[1.6] text-[#2b1b06] shadow-[0_6px_22px_rgba(230,170,70,0.35)]"
          style={{ background: 'linear-gradient(135deg, #fbe9b7 0%, #f0c873 55%, #d79d45 100%)' }}
        >
          {text}
        </p>
      )}
    </div>
  );
}

/** the words typing in after a moment of "…" (a tap finishes them through `reveal`) */
function useTyping(text: string, fresh: boolean, reveal: React.MutableRefObject<ChatReveal> | null) {
  const chars = [...text.replace(/Obolo Order/g, 'Obolo\u00a0Order')];
  const [phase, setPhase] = useState<'dots' | 'typing' | 'done'>(fresh ? 'dots' : 'done');
  const [n, setN] = useState(fresh ? 0 : chars.length);
  useEffect(() => {
    if (phase === 'dots') {
      const t = setTimeout(() => setPhase('typing'), Math.min(200 + chars.length * 7, 520));
      return () => clearTimeout(t);
    }
    if (phase === 'typing') {
      if (n >= chars.length) return setPhase('done');
      const t = setTimeout(() => setN((x) => x + 1), chars[n] === '\n' ? 90 : 26);
      return () => clearTimeout(t);
    }
  }, [phase, n, chars]);
  if (reveal)
    reveal.current = {
      done: phase === 'done',
      finish: () => {
        setN(chars.length);
        setPhase('done');
      },
    };
  return { chars, phase, n };
}

/**
 * The premium bubble (cinema close-ups): wide, centred low, dark glass with a fine gold rule and a soft gold glow at its
 * top edge; the name as a small plate on the rule; larger Mincho.
 */
function PremiumLine({ entry, fresh, reveal, live }: { entry: Extract<ChatEntry, { kind: 'them' }>; fresh: boolean; reveal: React.MutableRefObject<ChatReveal> | null; live: boolean }) {
  const { chars, phase, n } = useTyping(entry.text, fresh, reveal);
  return (
    <div className={`flex justify-center ${fresh ? 'animate-[chatIn_0.42s_cubic-bezier(.2,.8,.2,1)_both]' : ''}`} data-premium>
      <div
        className="relative w-full max-w-[22rem] rounded-[22px] px-5 pb-3.5 pt-4 text-[16.5px] leading-[1.7] text-[#fbf3e0] backdrop-blur-md"
        style={{
          background: 'linear-gradient(180deg, rgba(34,24,48,0.86) 0%, rgba(12,8,20,0.9) 100%)',
          border: '1px solid rgba(236,198,120,0.55)',
          boxShadow: '0 14px 40px rgba(0,0,0,0.55), 0 0 24px rgba(236,190,100,0.12), inset 0 1px 0 rgba(255,236,190,0.18), inset 0 0 0 3px rgba(12,8,20,0.6), inset 0 0 0 4px rgba(236,198,120,0.14)',
        }}
      >
        <span className="absolute -top-[11px] left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-amber-200/60 bg-[#140d1f] px-3 py-[2px] text-[11px] tracking-[0.3em] text-amber-100" style={{ fontFamily: SERIF }}>
          <span className="h-px w-3 bg-gradient-to-r from-transparent to-amber-200/80" />
          {entry.name}
          <span className="h-px w-3 bg-gradient-to-l from-transparent to-amber-200/80" />
        </span>
        {phase === 'dots' ? (
          <SpeakingDots className="h-[28px] justify-center" />
        ) : (
          <p lang="ja" className="whitespace-pre-line text-center [line-break:strict] [word-break:keep-all] [overflow-wrap:anywhere] [text-wrap:balance]" style={{ fontFamily: SERIF, textShadow: '0 1px 8px rgba(0,0,0,0.6)' }}>
            <Phrased chars={chars} n={n} typing={phase === 'typing'} />
            {live && phase === 'done' && <span className="ml-1 inline-block h-1.5 w-1.5 animate-[cueBlink_1.1s_ease-in-out_infinite] rounded-full bg-amber-200 align-middle shadow-[0_0_6px_rgba(255,214,140,0.9)]" />}
          </p>
        )}
      </div>
    </div>
  );
}

function TheirLine({
  entry,
  grouped,
  fresh,
  talking,
  reveal,
  live,
}: {
  entry: Extract<ChatEntry, { kind: 'them' }>;
  grouped: boolean;
  fresh: boolean;
  talking: boolean;
  reveal: React.MutableRefObject<ChatReveal> | null;
  live: boolean;
}) {
  // the society's name never breaks across lines
  const chars = [...entry.text.replace(/Obolo Order/g, 'Obolo\u00a0Order')];
  // a moment of "…" before the words (shorter for short lines), then they type in
  const [phase, setPhase] = useState<'dots' | 'typing' | 'done'>(fresh ? 'dots' : 'done');
  const [n, setN] = useState(fresh ? 0 : chars.length);
  useEffect(() => {
    if (phase === 'dots') {
      const t = setTimeout(() => setPhase('typing'), Math.min(260 + chars.length * 9, 720));
      return () => clearTimeout(t);
    }
    if (phase === 'typing') {
      if (n >= chars.length) return setPhase('done');
      const t = setTimeout(() => setN((x) => x + 1), chars[n] === '\n' ? 90 : 26);
      return () => clearTimeout(t);
    }
  }, [phase, n, chars]);
  if (reveal) {
    reveal.current = {
      done: phase === 'done',
      finish: () => {
        setN(chars.length);
        setPhase('done');
      },
    };
  }
  return (
    <div className={`flex items-end gap-2 pr-10 ${fresh ? 'animate-[chatIn_0.38s_cubic-bezier(.2,.8,.2,1)_both]' : ''}`}>
      <div className="w-9 shrink-0">{!grouped && <Face avatar={entry.avatar} name={entry.name} talking={talking} />}</div>
      <div className="min-w-0">
        {!grouped && (
          <p className="mb-1 ml-1 text-[10.5px] tracking-[0.22em] text-amber-200/90 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]" style={{ fontFamily: SERIF }}>
            {entry.name}
          </p>
        )}
        <div
          className={`relative w-fit max-w-full rounded-[18px] px-3.5 py-2 text-[15px] leading-[1.6] text-white/95 backdrop-blur-md ${grouped ? 'rounded-tl-[18px]' : 'rounded-tl-[5px]'}`}
          style={{
            background: 'linear-gradient(180deg, rgba(38,28,56,0.80), rgba(14,10,24,0.80))',
            border: '1px solid rgba(240,205,140,0.22)',
            boxShadow: '0 8px 26px rgba(0,0,0,0.38), inset 0 1px 0 rgba(255,255,255,0.07)',
          }}
        >
          {phase === 'dots' ? (
            <SpeakingDots className="h-[24px] gap-1 px-1" />
          ) : (
            <p lang="ja" className="whitespace-pre-line [word-break:keep-all] [overflow-wrap:anywhere] [line-break:strict] [text-wrap:pretty]">
              <Phrased chars={chars} n={n} typing={phase === 'typing'} />
              {live && phase === 'done' && <span className="ml-1 inline-block h-1.5 w-1.5 animate-[cueBlink_1.1s_ease-in-out_infinite] rounded-full bg-amber-200 align-middle shadow-[0_0_6px_rgba(255,214,140,0.9)]" />}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Face({ avatar, name, talking }: { avatar?: Avatar; name: string; talking: boolean }) {
  return (
    <span className={`relative block h-9 w-9 rounded-full p-[1.5px] ${talking ? 'animate-[faceTalk_0.9s_ease-in-out_infinite]' : ''}`} style={{ background: 'linear-gradient(140deg, #fff1c4, #c9923a 55%, #6b4a1c)' }}>
      <span className={`block h-full w-full overflow-hidden rounded-full ${avatar?.dark ? 'bg-black' : 'bg-[radial-gradient(circle_at_50%_35%,#3b2c52,#120c1c)]'}`}>
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar.src} alt="" className="h-full w-full object-cover" style={{ objectPosition: avatar.pos ?? '50% 20%', transform: `scale(${avatar.zoom ?? 1})`, transformOrigin: avatar.pos ?? '50% 20%' }} />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-[13px] text-amber-100/80" style={{ fontFamily: SERIF }}>
            {name === '？？？' ? '?' : name.slice(0, 1)}
          </span>
        )}
      </span>
    </span>
  );
}

/**
 * What you can say / do now, as reply suggestions on your side. The tapped one becomes your line (the
 * caller adds it to the thread). The first few glow softly so it is clear they are there.
 */
export function ReplyChips({ options, onPick, action }: { options: string[]; onPick: (k: number) => void; action?: boolean }) {
  const hint = useHint();
  const [said, setSaid] = useState<number | null>(null);
  return (
    <div className="pb-safe pointer-events-none absolute inset-x-0 bottom-0 z-[12] px-3.5" style={{ fontFamily: SANS }}>
      <div className="mx-auto mb-5 flex max-w-md flex-wrap justify-end gap-2">
        {options.map((o, k) => (
          <button
            key={o}
            data-reply
            disabled={said !== null}
            // a deed (〔ボタンを押す〕) happens on the press, its sound at once; a reply is said after a beat
            {...(action
              ? fastTap(() => {
                  if (said !== null) return;
                  setSaid(k);
                  onPick(k);
                })
              : {
                  onClick: () => {
                    if (said !== null) return;
                    setSaid(k);
                    setTimeout(() => onPick(k), 260);
                  },
                })}
            className={`pointer-events-auto rounded-full border px-4 py-2.5 text-[14.5px] tracking-wide backdrop-blur-md transition duration-200 active:scale-95 ${
              said === k ? 'border-amber-100 bg-amber-200/90 text-[#2b1b06]' : said !== null ? 'border-white/10 bg-black/30 text-white/30' : 'border-amber-200/45 bg-[rgba(16,11,26,0.62)] text-amber-50'
            }`}
            style={{ opacity: 0, animation: `chatInR 0.4s ${0.12 + k * 0.09}s cubic-bezier(.2,.8,.2,1) forwards${hint && said === null ? `, hintGlow 2.2s ${0.6 + k * 0.25}s ease-in-out infinite` : ''}` }}
          >
            {action && <span className="mr-1.5 text-amber-200">✦</span>}
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The message bar: a name (or words) typed in and sent like a message. */
export function MessageBar({
  placeholder,
  initial = '',
  valid = () => true,
  note,
  onSend,
  reading: askReading = false,
  initialReading = '',
}: {
  placeholder: string;
  initial?: string;
  valid?: (v: string, reading: string) => boolean;
  note?: (v: string) => ReactNode;
  onSend: (v: string, reading?: string) => Promise<void>;
  /**
   * M-R350 (client 2026-11-29): a name — when it has kanji, 「読み方（カタカナ）」 appears right under it (hiragana typed
   * there becomes katakana) and is sent with it
   */
  reading?: boolean;
  initialReading?: string;
}) {
  const [v, setV] = useState(initial);
  const [r, setR] = useState(initialReading);
  const kanji = askReading && hasKanji(v);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // the name can be said, too (client 2026-11-22: answer by pressing the mic button)
  const micOk = useContext(MicAllowed);
  const dict = useDictation({ field: input, value: v, onChange: setV, maxLength: 24, path: 'story' });
  const recordNote = useRecordNotice(dict.listening, dict.engine);
  // client 2026-12-11 (one input for every talk): the 魔方陣 mic first; ⌨ beside it opens the field
  const voiceFirst = micOk && dict.supported;
  const [typing, setTyping] = useState(!voiceFirst);
  useEffect(() => {
    if (micOk) return;
    const t = setTimeout(() => input.current?.focus(), 450);
    return () => clearTimeout(t);
  }, []);
  const reading = kanji ? toKatakana(r).trim() : '';
  const ok = !!v.trim() && valid(v, reading) && !busy;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setBusy(true);
    setErr(null);
    try {
      await onSend(v.trim(), reading || undefined);
    } catch (x) {
      setErr(x instanceof Error ? x.message : String(x));
      setBusy(false);
    }
  };
  const readingField = kanji && (
    <div className="mt-2 flex items-center rounded-full border border-amber-200/30 bg-[rgba(16,11,26,0.72)] py-2.5 pl-4 pr-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)] backdrop-blur-xl animate-[chatIn_0.35s_cubic-bezier(.2,.8,.2,1)_both]">
      <input
        value={r}
        // hiragana becomes katakana — once the IME has committed it (changing it mid-composition breaks the IME)
        onChange={(e) => setR((e.nativeEvent as InputEvent).isComposing ? e.target.value : toKatakana(e.target.value))}
        onCompositionEnd={(e) => setR(toKatakana(e.currentTarget.value))}
        onBlur={(e) => setR(toKatakana(e.currentTarget.value))}
        maxLength={NAME_READING_MAX}
        placeholder="読み方（カタカナ）"
        aria-label="読み方（カタカナ）"
        enterKeyHint="send"
        className="min-w-0 flex-1 bg-transparent text-[16px] text-amber-50 outline-none placeholder:text-white/35"
      />
    </div>
  );
  const status = err ? <p className="text-xs text-rose-300">{err}</p> : dict.advice && !dict.listening ? <p className="text-xs leading-relaxed text-amber-100/85">{dict.advice.text}</p> : recordNote ? <p className="text-xs text-amber-100/70" data-testid="mic-record-notice">{RECORD_NOTICE_POLITE}</p> : dict.listening && dict.phase === 'thinking' ? <SpeakingDots className="justify-center" dot="h-1.5 w-1.5 bg-amber-100/80" testId="voice-transcribing" /> : null;
  if (!typing)
    return (
      <form onSubmit={send} className="pb-safe absolute inset-x-0 bottom-0 z-[12] px-3" style={{ fontFamily: SANS }} data-testid="name-voice">
        <div className="mx-auto mb-3 flex max-w-md flex-col items-center animate-[chatIn_0.45s_cubic-bezier(.2,.8,.2,1)_both]">
          {/* the name heard so far, with 〔送る〕 (the hidden field is what the dictation writes into) */}
          <input ref={input} value={v} onChange={(e) => setV(e.target.value)} className="sr-only" tabIndex={-1} aria-hidden />
          <div className="mb-1 min-h-[18px] px-2 text-center">{status ?? (!v ? note?.(v) : null)}</div>
          {(v || dict.interim) && (
            <div className="mb-2 flex w-full items-center gap-2 rounded-full border border-amber-200/30 bg-[rgba(16,11,26,0.72)] p-1.5 pl-4 backdrop-blur-xl" data-testid="name-heard">
              <span className="min-w-0 flex-1 truncate text-[16px] font-bold text-amber-50">
                {v}
                {dict.listening && dict.interim ? <span className="voice-interim text-amber-50/70">{dict.interim}</span> : null}
              </span>
              {v && !dict.listening && (
                <button type="submit" disabled={!ok} className="h-9 shrink-0 rounded-full px-3.5 text-[13.5px] font-black text-[#2b1b06] disabled:opacity-40" style={{ background: 'linear-gradient(135deg, #fbe9b7, #d79d45)' }}>
                  {busy ? '…' : '送る'}
                </button>
              )}
            </div>
          )}
          {v && note?.(v) && <div className="mb-1 px-2 text-center text-xs">{note(v)}</div>}
          {readingField && <div className="mb-2 w-full">{readingField}</div>}
          <div className="relative flex w-full items-center justify-center">
            <MoonMic level={null} active={dict.listening} onClick={dict.toggle} label={dict.listening ? '話し終わった' : 'マイクで話す'} testId="name-mic">
              {dict.listening ? <StopGlyph /> : <SigilMicGlyph />}
            </MoonMic>
            <span className="absolute right-0 top-1/2 -translate-y-1/2">
              <SigilKeysButton onClick={() => (dict.listening && dict.toggle(), setTyping(true))} label="文字で入れる" />
            </span>
          </div>
          <p className="mt-1 text-[12px] text-amber-50/70">{dict.listening ? '話しおわったら、もう一度タップ' : 'タップして、話してね'}</p>
        </div>
      </form>
    );
  return (
    <form onSubmit={send} className="pb-safe absolute inset-x-0 bottom-0 z-[12] px-3" style={{ fontFamily: SANS }}>
      <div className="mx-auto mb-3 max-w-md animate-[chatIn_0.45s_cubic-bezier(.2,.8,.2,1)_both]">
        <div className="mb-1.5 min-h-[18px] px-2 text-right">{err ? <p className="text-xs text-rose-300">{err}</p> : dict.advice && !dict.listening ? <p className="text-xs leading-relaxed text-amber-100/85">{dict.advice.text}</p> : recordNote ? <p className="text-xs text-amber-100/70" data-testid="mic-record-notice">{RECORD_NOTICE_POLITE}</p> : dict.listening && dict.phase === 'thinking' ? <SpeakingDots className="justify-end" dot="h-1.5 w-1.5 bg-amber-100/80" testId="voice-transcribing" /> : dict.listening && dict.interim ? <p className="voice-interim truncate text-xs text-amber-50" data-testid="voice-interim">{v}{dict.interim}</p> : note?.(v)}</div>
        <div className="flex items-center gap-2 rounded-full border border-amber-200/30 bg-[rgba(16,11,26,0.72)] p-1.5 pl-4 shadow-[0_10px_30px_rgba(0,0,0,0.45)] backdrop-blur-xl">
          <input
            ref={input}
            value={v}
            onChange={(e) => setV(e.target.value)}
            maxLength={24}
            placeholder={placeholder}
            enterKeyHint="send"
            autoFocus={voiceFirst}
            className="min-w-0 flex-1 bg-transparent text-[16px] text-amber-50 outline-none placeholder:text-white/35"
          />
          {voiceFirst && (
            // client 2026-12-11: no mic inside the field — the small 魔方陣 sigil goes back to the voice layout
            <SigilMicSmall onClick={() => setTyping(false)} label="声で入れる" size={40} />
          )}
          <button
            type="submit"
            disabled={!ok}
            aria-label="送る"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition active:scale-90 disabled:opacity-35"
            style={{ background: 'linear-gradient(135deg, #fbe9b7, #d79d45)' }}
          >
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2b1b06]/30 border-t-[#2b1b06]" />
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-[#2b1b06]" aria-hidden>
                <path d="M3.4 20.4 21 12 3.4 3.6l.1 6.5L15 12 3.5 13.9z" />
              </svg>
            )}
          </button>
        </div>
        {readingField}
      </div>
    </form>
  );
}

/**
 * The words of a bubble with line breaks allowed only between phrases (lib/story/phrases.ts, client 2026-11-29): the
 * typed part, then the rest invisible so the bubble keeps its final shape while it types.
 */
function Phrased({ chars, n, typing }: { chars: string[]; n: number; typing: boolean }) {
  const breaks = phraseBreaks(chars.join(''));
  const run = (from: number, to: number) => {
    const out: React.ReactNode[] = [];
    let buf = '';
    for (let k = from; k < to; k++) {
      buf += chars[k];
      if (breaks.has(k) && chars[k] !== '\n') {
        out.push(buf, <wbr key={k} />);
        buf = '';
      }
    }
    if (buf) out.push(buf);
    return out;
  };
  return (
    <>
      {run(0, n)}
      {typing && <span className="invisible">{run(n, chars.length)}</span>}
    </>
  );
}
