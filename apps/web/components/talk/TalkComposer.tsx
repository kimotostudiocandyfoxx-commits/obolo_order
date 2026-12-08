'use client';

import { MicAura } from '@/components/mic/MicAura';
import { SpeakingDots } from '@/components/story/SpeakingDots';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MicGlyph, SendGlyph } from '@/components/dachi/HoldMic';
import { MicNotice } from '@/components/mic/MicCheck';
import { useVoiceEdit, VoiceText } from '@/components/mic/VoiceText';
import { EDIT_WORDS } from '@/lib/mic/edit';
import { micAdvice, RECORD_NOTICE, type MicPath } from '@/lib/mic/core';
import { useRecordNotice } from '@/lib/mic/useRecordNotice';
import { currentEnv } from '@/lib/mic/env';
import type { HearPhase } from '@/lib/mic/hear';
import { useDictation } from '@/lib/useDictation';
import { bargeIn } from '@/lib/voice/barge';

/**
 * The talk's bottom (M-R232 §3): the mic button in the middle; the keyboard only when answering in letters (⌨ at the
 * side). What is heard shows above the mic with 〔送る〕. `onState` tells the talk when you are speaking or typing (the
 * others turn to you) and when the keyboard is up (the people go chest up and move up).
 *
 * Client 2026-11-27 (phones: 「マイクが反応しないことが多い」): the mic never opens the keyboard by itself any more — where
 * the browser has no speech recognition (iPhone Chrome, in-app browsers) it records and the server makes the words
 * (lib/mic/hear.ts). While it listens a ring follows the loudness and a line says what it is doing; when it cannot,
 * one line says what to do, with 〔マイクをためす〕.
 */
/** PROVISIONAL wording: what the mic is doing now */
export const MIC_PHASE_WORDS: Record<HearPhase, string> = {
  opening: 'マイクをひらいているよ…',
  listening: 'マイクに口を近づけてゆっくり話してね', // client 2026-12-02 (was 「聞いているよ。話してね」)
  hearing: '聞こえているよ',
  // client 2026-12-01: only the recorder's last piece is on its way then (a second or so): three dots, no words
  thinking: '',
};
export function TalkComposer({
  onSend,
  placeholder,
  disabled = false,
  maxLength = 2000,
  onState,
  side,
  initial = '',
  startTyping = false,
  onVoice,
  hint,
  micPath = 'bati',
  cost,
  lead,
  stages,
}: {
  onSend: (text: string) => void | Promise<void>;
  placeholder: string;
  disabled?: boolean;
  maxLength?: number;
  onState?: (s: { listening: boolean; keyboard: boolean }) => void;
  /** something small at the left of the mic (〔作品を送る〕 …) */
  side?: ReactNode;
  initial?: string;
  /** open with the keyboard (the review page) */
  startTyping?: boolean;
  /** the mic button beside the field goes back to the caller's own mic (the ダチ talk's held mic) instead of dictation */
  onVoice?: () => void;
  /** R18: the talk is resting ({bati} has no mana / is tired): a calm hint where the mic and typing are (not an error) */
  hint?: string;
  /** where this mic is (the diagnostics) */
  micPath?: MicPath;
  /**
   * client 2026-11-27: what sending these words takes, shown small beside 〔送る〕 before the send (「−0.3」; null = nothing
   * — the ダチ talk of a member whose words are read by the default cute voice, shared/cuteVoice.ts)
   */
  cost?: (text: string) => { text: string; label: string } | null;
  /**
   * client 2026-12-08 (Moon UI): the talk's own buttons (Bluena, the 月のスマホ) — at the left of the field while typing; the
   * mic then sits inside the field's right end, and 〔送る〕 stays visible with its word
   */
  lead?: ReactNode;
  /**
   * client 2026-12-08 「見せ場」: a long press on 〔送る〕 offers 〔ギャグで〕〔ドラマチックに〕 (a few a day, free) — the line is
   * shown big up to each viewer's own setting. `left`: how many are left today
   */
  stages?: { left: number; onSend: (text: string, stage: 'gag' | 'drama') => void | Promise<void> };
}) {
  const [text, setText] = useState(initial);
  const [typing, setTyping] = useState(startTyping);
  const [focus, setFocus] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const [stageMenu, setStageMenu] = useState(false);
  const press = useRef<number | null>(null);
  const held = useRef(false);
  // client 2026-11-27: the heard words are fixed in place — a tap puts a caret, 〔けす〕 takes a character, the mic puts
  // the new words at the caret (components/mic/VoiceText.tsx). Not while typing: the field has its own cursor.
  const edit = useVoiceEdit(text, setText);
  const mic = useDictation({ field, value: text, onChange: setText, maxLength, path: micPath, caret: typing ? undefined : edit });
  // this browser has no mic way at all: said in a line (the keyboard is one tap away, never opened by itself)
  const [noMic, setNoMic] = useState(false);
  useEffect(() => {
    onState?.({ listening: mic.listening || (typing && !!text.trim()), keyboard: typing && focus });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mic.listening, typing, focus, text]);
  const go = async () => {
    const t = text.trim();
    if (!t || disabled) return;
    if (mic.listening) mic.toggle();
    setText('');
    await onSend(t);
  };
  const price = text.trim() && cost ? cost(text.trim()) : null;
  const priceTag = price && (
    <span className="shrink-0 text-[10px] tracking-[0.08em] text-amber-200/70" aria-label={price.label} data-testid="composer-cost">
      {price.text}
    </span>
  );
  const advice = mic.listening ? null : (mic.advice ?? (noMic ? micAdvice('unsupported', currentEnv()) : null));
  // the ring around the mic: the real loudness (the recorder), or a set size while the recogniser hears a voice
  // story chat 2026-11-27: the first take sent to the server says, once, that the voice is not kept
  const recordNote = useRecordNotice(mic.listening, mic.engine);
  const loud = !mic.listening ? 0 : mic.level !== null ? Math.min(1, mic.level * 1.5) : mic.phase === 'hearing' ? 0.6 : 0.12;

  if (hint)
    return (
      <div className="pb-safe flex flex-col items-center px-4 pb-[18px] pt-1" data-testid="composer-rest">
        <div aria-disabled="true" className="grid h-[74px] w-[74px] place-items-center rounded-full text-[#070b24] opacity-30" style={{ background: 'radial-gradient(circle at 35% 30%,#ffffff,#cdd8ff 55%,#9fb2ff)' }}>
          <MicGlyph className="h-[30px] w-[30px]" />
        </div>
        <p className="mt-2 max-w-sm text-center text-[12px] leading-relaxed text-[#cdd3f5]/80">{hint}</p>
      </div>
    );

  if (typing)
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
        className="pb-safe flex items-center gap-2 px-3 pb-2.5 pt-2"
      >
        {lead}
        {!lead && (
          <button type="button" onClick={() => (onVoice ? onVoice() : setTyping(false))} aria-label="声で話す" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[rgba(210,220,255,.22)] bg-[rgba(16,22,64,.46)] backdrop-blur-[10px] text-[#f4f1ff]">
            <MicGlyph />
          </button>
        )}
        <span className="relative flex h-11 min-w-0 flex-1">
          <input
            ref={field}
            autoFocus
            value={text}
            maxLength={maxLength}
            enterKeyHint="send"
            onChange={(e) => {
              // R14: starting to type takes the turn (a voice still speaking stops)
              if (!text && e.target.value) bargeIn();
              setText(e.target.value);
            }}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            placeholder={placeholder}
            className={`h-11 min-w-0 flex-1 rounded-full border border-[rgba(240,215,150,.28)] bg-[rgba(16,22,64,.5)] backdrop-blur-[10px] pl-4 ${lead ? 'pr-11' : 'pr-4'} text-[16px] font-bold text-[#f4f1ff] outline-none placeholder:text-[#b9bde6]/60 focus:border-[rgba(240,215,150,.55)]`}
          />
          {lead && (
            <button type="button" onClick={() => (onVoice ? onVoice() : setTyping(false))} aria-label="声で話す" className="absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-full text-[#dfe6ff]" data-testid="composer-voice">
              <MicGlyph />
            </button>
          )}
        </span>
        {priceTag}
        {/* Moon UI: 〔送る〕 always there with its word (Enter sends too: this is a form); a long press: 「見せ場」 */}
        <span className="relative flex shrink-0">
        {stageMenu && stages && (
          <>
            <span role="presentation" onClick={() => setStageMenu(false)} className="fixed inset-0 z-[70]" />
            <span className="absolute bottom-[52px] right-0 z-[71] flex w-[200px] flex-col gap-1 rounded-2xl border border-[rgba(240,215,150,.3)] bg-[rgba(12,17,52,.96)] p-1.5 shadow-[0_10px_30px_rgba(0,0,0,.5)] backdrop-blur-xl" data-testid="stage-menu">
              <span className="px-2 pb-0.5 pt-1 text-[11.5px] text-amber-100/80">見せ場にする（きょう あと{stages.left}回）</span>
              {(
                [
                  ['gag', 'ギャグで'],
                  ['drama', 'ドラマチックに'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  disabled={stages.left <= 0 || !text.trim()}
                  onClick={() => {
                    const t = text.trim();
                    setStageMenu(false);
                    if (!t) return;
                    setText('');
                    void stages.onSend(t, k);
                  }}
                  className="min-h-[44px] rounded-xl px-3 text-left text-[14.5px] font-bold text-[#f4f1ff] active:bg-white/10 disabled:opacity-40"
                  data-testid={`stage-${k}`}
                >
                  {k === 'gag' ? '💥 ' : '🎬 '}
                  {label}
                </button>
              ))}
            </span>
          </>
        )}
        <button
          onPointerDown={() => {
            held.current = false;
            if (!stages || !text.trim()) return;
            press.current = window.setTimeout(() => {
              held.current = true;
              setStageMenu(true);
            }, 480);
          }}
          onPointerUp={() => press.current && window.clearTimeout(press.current)}
          onPointerLeave={() => press.current && window.clearTimeout(press.current)}
          onClick={(e) => {
            if (held.current) {
              e.preventDefault();
              held.current = false;
            }
          }}
          onContextMenu={(e) => stages && e.preventDefault()}
          disabled={!text.trim() || disabled} aria-label="送る" data-testid="composer-send" className="flex h-11 shrink-0 items-center justify-center gap-1 rounded-full px-3.5 text-[14px] font-bold text-[#070b24] disabled:opacity-40" style={{ background: 'radial-gradient(circle at 35% 30%,#fffaf0,#f1dfae 55%,#d9b86a)' }}>
          <SendGlyph />
          送る
        </button>
        </span>
      </form>
    );

  return (
    <div className="pb-safe relative flex flex-col items-center px-4 pb-[18px] pt-1">
      {/* what was heard, with 〔送る〕 */}
      {(text.trim() || mic.interim) && (
        <div className="mb-2 w-full max-w-sm rounded-2xl border border-[rgba(210,220,255,.22)] bg-[rgba(16,22,64,.46)] backdrop-blur-[10px] px-3 py-2" data-testid="composer-heard">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <VoiceText value={text} edit={edit} interim={mic.interim} locked={mic.listening} className="text-[14px] font-bold leading-snug text-[#f4f1ff]" toolClass="mt-2" />
            </div>
            {text.trim() && !mic.listening && (
              <div className="flex shrink-0 flex-col items-center gap-0.5 self-start">
                <button onClick={() => void go()} disabled={disabled} className="rounded-full bg-[#dfe6ff] px-3 py-1.5 text-[13px] font-bold text-[#070b24] disabled:opacity-40">
                  送る
                </button>
                {priceTag}
              </div>
            )}
          </div>
          {text.trim() && !mic.listening && (
            <div className="mt-1 text-right">
              <button onClick={() => setText('')} className="text-[12px] text-amber-50/55">
                {EDIT_WORDS.clear}
              </button>
            </div>
          )}
        </div>
      )}
      <MicNotice advice={advice} className="mb-2 max-w-sm text-center text-[12px] leading-relaxed text-amber-100/90 [text-shadow:0_1px_4px_#000]" linkClass="ml-1 rounded-full border border-amber-100/50 px-2 py-0.5 text-[11px] font-bold text-amber-50" />
      {mic.listening && mic.phase && (
        <p className="mb-2 text-center text-[12px] font-bold text-[#dfe6ff] [text-shadow:0_1px_4px_#000]" data-testid="mic-phase" data-phase={mic.phase} data-engine={mic.engine ?? ''} role="status">
          {mic.phase === 'thinking' ? <SpeakingDots className="inline-flex h-[1em] justify-center align-middle" dot="h-1.5 w-1.5 bg-[#dfe6ff]/85" testId="voice-transcribing" /> : MIC_PHASE_WORDS[mic.phase]}
          {mic.engine === 'record' && (mic.phase === 'listening' || mic.phase === 'hearing') && <span className="ml-1 font-normal text-[#b9bde6]">（話し終わったら、もう一度タップ）</span>}
          {recordNote && mic.engine === 'record' && <span className="mt-0.5 block font-normal text-[#b9bde6]" data-testid="mic-record-notice">{RECORD_NOTICE}</span>}
        </p>
      )}
      <div className="relative flex w-full items-center justify-center">
        {side && <div className="absolute left-0 top-1/2 -translate-y-1/2">{side}</div>}
        {/* the hidden field the dictation writes into */}
        <input ref={field} value={text} onChange={(e) => setText(e.target.value)} className="sr-only" tabIndex={-1} aria-hidden />
        {/* the prototype's big glowing mic (design/talk/proto.html .mic) */}
        <button
          data-testid="talk-mic"
          onClick={() => {
            // R14 (client 2026-11-25): the mic pressed while {bati} speaks — {bati} stops, its words show whole, you talk
            if (!mic.listening) bargeIn({ mic: true });
            if (mic.supported) mic.toggle();
            else setNoMic(true);
          }}
          disabled={disabled}
          aria-label={mic.listening ? '話し終わる' : '話す'}
          className="relative grid h-[74px] w-[74px] place-items-center rounded-full text-[#070b24] transition active:scale-95 disabled:opacity-40"
          style={{ background: 'radial-gradient(circle at 35% 30%,#ffffff,#cdd8ff 55%,#9fb2ff)', boxShadow: '0 0 0 6px rgba(223,230,255,.16),0 0 32px rgba(160,180,255,.55)', animation: mic.listening ? 'talk-pulse 1.2s ease-in-out infinite' : undefined }}
        >
          {/* it hears you: the voice's light swells with the loudness (client 2026-12-01, components/mic/MicAura.tsx) */}
          <MicAura level={loud} active={mic.listening && mic.phase !== 'thinking'} testId="mic-ring" />
          <MicGlyph className="relative h-[30px] w-[30px]" />
        </button>
        <button onClick={() => (bargeIn(), setTyping(true))} aria-label="文字で答える" className="absolute right-0 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-[rgba(210,220,255,.22)] bg-[rgba(16,22,64,.46)] backdrop-blur-[10px] text-[15px] text-[#f4f1ff]">
          ⌨
        </button>
      </div>
    </div>
  );
}
