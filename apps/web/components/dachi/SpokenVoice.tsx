'use client';

import { DACHI_TEXT_MAX } from '@obolo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MicNotice } from '@/components/mic/MicCheck';
import { useVoiceEdit, VoiceText } from '@/components/mic/VoiceText';
import { AiFixButton, FixBar, FixReviewView, useVoiceFix } from '@/components/mic/VoiceFix';
import { diffPieces } from '@obolo/shared';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useLiveCaption } from '@/lib/mic/liveCaption';
import { currentEnv, recognizerClass } from '@/lib/mic/env';
import { micMeter } from '@/lib/mic/meter';
import { liveWordsPlan } from '@/lib/mic/liveWords';
import { useDictation } from '@/lib/useDictation';
import { bargeIn } from '@/lib/voice/barge';
import { primeAudio } from '@/lib/onboarding/audio';
import { miniSpecOf, useMiniPrefs } from '@/lib/voice/miniVoicePrefs';
import { LOOK_ANIMAL_KEY } from '@obolo/shared';
import { MicGlyph, SendGlyph } from './HoldMic';
import { MOON_MIC, MOON_SMALL, MoonLive, MoonMic, SigilMicGlyph, StopGlyph } from './MoonMic';

/**
 * The ダチ talk's voice message as the mini voice (client 2026-12-09: 「こっちの路線で行こう」; shared miniVoice.ts).
 * Nothing is recorded and nothing is paid for: the phone's own recogniser hears the words (iPhone / iPad too — no
 * recorder fights it for the microphone now; lib/mic/liveWords.ts), they appear live in the glass, can be fixed in
 * place (caret, 〔けす〕, the big mic says it again at the caret), and 〔送る〕 sends them as words with your mini voice
 * spec — every phone sounds them in your voice (your animal, your pitch step, your quirk). A phone with no recogniser
 * (an in-app browser) types instead. The same one big mic, the same place for the thumb as before.
 */

/** PROVISIONAL wording (the story chat confirms) */
export const SPOKEN_WORDS = {
  idle: 'タップして、話してね',
  listening: 'きいてるよ…',
  speaking: '話しおわったら、もう一度タップ',
  noWords: 'ことばは、聞きとれなかったよ。マイクで言い直せるよ',
  sayAgain: 'タップで、言い直す',
  saying: '言い直し中…（もう一度タップで、おわり）',
  retake: 'やめる',
  send: '送る',
  type: '文字で直す',
  typeDone: 'できた',
  typeHere: 'ここに書いてね',
  failed: 'うまくいかなかったみたい。もう一度、ためしてね',
  flagged: 'そのことばは、送れないみたい',
} as const;

const GLASS = 'rounded-[28px] border border-[rgba(232,205,140,.28)] bg-[linear-gradient(180deg,rgba(18,24,70,.84),rgba(8,12,44,.9))] shadow-[0_18px_44px_rgba(0,0,0,.5),inset_0_1px_0_rgba(255,236,190,.12)] backdrop-blur-xl';

/**
 * client 2026-12-09 (one chat grammar everywhere): the same composer for ダチ, the story characters, {bati}'s talk and
 * Bluena's search. `idleText` replaces 「タップして、話してね」 (Bluena: 「なに探してる？」), `maxLength` the talk's limit.
 * 〔送る〕 never waits: the words go at once (the talk shows them and their mini voice straight away) and come back to the
 * card only if the send fails.
 */
export function SpokenVoice({ onSpoken, disabled, left, right, idleText, maxLength = DACHI_TEXT_MAX }: { onSpoken: (text: string) => Promise<void>; disabled?: boolean; left?: ReactNode; right?: ReactNode; idleText?: string; maxLength?: number }) {
  const [plan] = useState(() => (typeof window === 'undefined' ? { engine: 'none' as const, record: false } : liveWordsPlan({ env: currentEnv(), hasRecognizer: !!recognizerClass(), sendsRecording: false })));
  const canHear = plan.engine === 'browser';
  const [listening, setListening] = useState(false);
  const [card, setCard] = useState(false);
  const [caption, setCaption] = useState('');
  const [typing, setTyping] = useState(!canHear);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const live = useLiveCaption(listening, canHear);
  const liveNow = useRef('');
  useEffect(() => {
    if (live.text) liveNow.current = live.text;
  }, [live.text]);
  // the ring breathes while words keep coming — and, where it is safe, follows the voice itself (useVoiceLevel)
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (!listening) return setPulse(0);
    setPulse(0.75);
    const t = setTimeout(() => setPulse(0.25), 220);
    return () => clearTimeout(t);
  }, [live.text, listening]);
  const voice = useVoiceLevel(listening && canHear);
  const level = voice === null ? pulse : Math.max(voice, pulse * 0.35);
  // the sessions run out by themselves after about a minute on iPhone (the hook starts the next one): a long silence ends it here
  const toggle = () => {
    if (listening) {
      setListening(false);
      setCaption(liveNow.current.trim());
      liveNow.current = '';
      setCard(true);
      return;
    }
    setErr(null);
    liveNow.current = '';
    bargeIn({ mic: true });
    // the tap opens the sound too (iOS): the answer's voice must not wait for another tap
    primeAudio();
    setListening(true);
  };
  const drop = () => {
    setCard(false);
    setCaption('');
    setErr(null);
    if (!canHear) setTyping(true);
  };
  const send = async () => {
    const t = caption.trim();
    if (!t) return;
    // client 2026-12-09 (「待たされてる感じ」): no spinner — the card closes at once, the talk shows the line and plays its
    // mini voice while the server takes it; a failure brings the words back here with one calm line
    primeAudio();
    setErr(null);
    setCard(false);
    setCaption('');
    if (!canHear) setTyping(true);
    try {
      await onSpoken(t);
    } catch (e) {
      setCaption(t);
      setCard(true);
      setErr(e instanceof ApiError && e.code === 'CONTENT_FLAGGED' ? SPOKEN_WORDS.flagged : e instanceof ApiError && e.code === 'DACHI_DAILY_CAP' ? e.message : SPOKEN_WORDS.failed);
    }
  };

  if (card || !canHear) return <SpokenCard caption={caption} onCaption={setCaption} typing={typing} onTyping={setTyping} canHear={canHear} busy={busy} err={err} onDrop={drop} onSend={() => void send()} left={card ? undefined : left} maxLength={maxLength} />;

  return (
    <div className="pb-safe px-3">
      <div className="mx-auto mb-3 max-w-md">
        {listening && (
          <MoonLive text={live.text} listening={SPOKEN_WORDS.listening} />
        )}
        <div className="relative flex items-center justify-center pb-1 pt-2">
          {!listening && <div className="absolute left-1 top-1/2 -translate-y-1/2">{left}</div>}
          {right && !listening && <div className="absolute right-1 top-1/2 -translate-y-1/2">{right}</div>}
          <MoonMic level={level} active={listening} disabled={disabled} onClick={toggle} label={listening ? '話しおわる' : '話しはじめる'} testId="tap-mic">
            {listening ? <StopGlyph /> : <SigilMicGlyph />}
          </MoonMic>
        </div>
        <p className={`mt-2 min-h-[18px] px-2 text-center text-[12.5px] tracking-[0.06em] [text-shadow:0_1px_4px_#000] ${err ? 'text-rose-300' : 'text-[#d9dcf7]'}`} data-testid="tapvoice-note" role="status">
          {err ?? (listening ? SPOKEN_WORDS.speaking : (idleText ?? SPOKEN_WORDS.idle))}
        </p>
      </div>
    </div>
  );
}

/** after speaking: the words to fix (caret, 〔けす〕, say again at the caret), ✕ and 〔送る〕 — and a small 「きいてみる」 */
export function SpokenCard({
  caption,
  onCaption,
  typing,
  onTyping,
  canHear,
  busy,
  err,
  onDrop,
  onSend,
  left,
  maxLength = DACHI_TEXT_MAX,
}: {
  caption: string;
  onCaption: (v: string) => void;
  typing: boolean;
  onTyping: (t: boolean) => void;
  canHear: boolean;
  busy: boolean;
  err: string | null;
  onDrop: () => void;
  onSend: () => void;
  left?: ReactNode;
  maxLength?: number;
}) {
  const field = useRef<HTMLInputElement>(null);
  const edit = useVoiceEdit(caption, onCaption);
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !caption || edit.sel) return;
    placed.current = true;
    edit.setSel({ a: caption.length, b: caption.length });
  }, [caption, edit]);
  // client 2026-12-10: the mic's mendings (components/mic/VoiceFix.tsx) — free first, the AI only when pressed
  const fx = useVoiceFix(caption, onCaption, edit);
  const mended = useRef(false);
  useEffect(() => {
    // the words just heard are put right once, free (the app's words, the names, what the member mended before)
    if (mended.current || !caption || typing) return;
    mended.current = true;
    const t = fx.mendHeard(caption);
    if (t !== caption) onCaption(t);
  }, [caption, typing, fx, onCaption]);
  const mic = useDictation({ field, value: caption, onChange: onCaption, maxLength, path: 'dachi', caret: typing ? undefined : edit, mend: typing ? undefined : fx.mendSaid });
  // 〔キーボードで打つ〕: the field opens with the tapped word selected, so the phone's own candidates come up (free);
  // a single word changed there is learned when the field closes
  const pending = useRef<{ a: number; b: number } | null>(null);
  const typedFrom = useRef<string | null>(null);
  useEffect(() => {
    const s = pending.current;
    const f = field.current;
    if (!typing || !s || !f) return;
    pending.current = null;
    try {
      f.focus();
      f.setSelectionRange(s.a, s.b);
    } catch {
      /* a field that takes no selection */
    }
  }, [typing]);
  const toKeyboard = (w: { a: number; b: number }) => {
    pending.current = w;
    typedFrom.current = caption;
    fx.setOpen(false);
    if (mic.listening) mic.stop();
    onTyping(true);
  };
  const toggleTyping = () => {
    if (mic.listening) mic.stop();
    if (typing && typedFrom.current != null) {
      const changed = diffPieces(typedFrom.current, caption).filter((p) => 'was' in p);
      const one = changed.length === 1 ? (changed[0] as { was: string; now: string }) : null;
      if (one && one.was && one.now && one.was.length <= 24 && one.now.length <= 24) fx.learn(one.was, one.now);
      typedFrom.current = null;
    }
    onTyping(!typing);
  };
  const { me } = useAuth();
  const prefs = useMiniPrefs();
  const spec = miniSpecOf(me?.id ?? '', prefs, me?.story?.[LOOK_ANIMAL_KEY]);
  const sendable = !!caption.trim() && !busy && !mic.listening;
  return (
    <div className="pb-safe px-3" data-testid="voice-draft">
      <div className="mx-auto mb-3 max-w-md">
        <div className={`${GLASS} relative px-5 pb-3 pt-4`}>
          {typing ? (
            <input ref={field} autoFocus value={caption} maxLength={maxLength} placeholder={SPOKEN_WORDS.typeHere} onChange={(e) => onCaption(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && sendable && onSend()} className="w-full bg-transparent pr-10 text-[18px] font-bold text-[#fbf6e9] outline-none placeholder:text-[#cfd3f7]/50" aria-label={SPOKEN_WORDS.type} data-testid="spoken-type" />
          ) : fx.review ? (
            <div className="pr-9">
              <FixReviewView fx={fx} />
            </div>
          ) : caption || mic.interim ? (
            <div className="pr-9">
              <VoiceText value={caption} edit={edit} interim={mic.interim} locked={mic.listening} hint={false} onTouch={() => fx.setOpen(true)} className="text-[19px] font-bold leading-relaxed text-[#fbf6e9] [text-shadow:0_1px_8px_rgba(0,0,0,.5)]" toolClass="mt-2" testId="voice-caption" />
              <FixBar fx={fx} onKeyboard={toKeyboard} />
              {!fx.word && caption.trim() && !mic.listening && (
                <div className="mt-2 flex justify-end">
                  <AiFixButton fx={fx} />
                </div>
              )}
            </div>
          ) : (
            <p className="py-2 pr-9 text-[14px] leading-relaxed text-[#cfd3f7]/85" data-testid="voice-caption-empty">
              {SPOKEN_WORDS.noWords}
            </p>
          )}
          {!typing && <input ref={field} value={caption} readOnly className="sr-only" tabIndex={-1} aria-hidden />}
          {canHear && (
            <button type="button" onClick={toggleTyping} aria-label={typing ? SPOKEN_WORDS.typeDone : SPOKEN_WORDS.type} data-testid="voice-type" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-[13px] text-[#e9e4ff]/70 transition hover:text-white active:scale-95">
              {typing ? '✓' : '⌨'}
            </button>
          )}
          {/* client 2026-12-09: no 「〇〇の声で、きいてみる」 preview — the mini voice plays when the line is sent */}
          <MicNotice advice={mic.listening ? null : mic.advice} className="mt-1 text-[11px] leading-relaxed text-amber-100/90" linkClass="ml-1 rounded-full border border-amber-100/50 px-2 py-0.5 text-[11px] font-bold text-amber-50" />
        </div>
        {err && <p className="mt-2 text-center text-xs text-rose-300">{err}</p>}
        {fx.note && !err && <p className="mt-2 text-center text-xs text-[#ffeacb]" data-testid="fix-note">{fx.note}</p>}
        <div className="relative mt-3 flex items-center justify-center pb-1">
          <div className="absolute left-1 top-1/2 -translate-y-1/2">
            {left ?? (
              <button type="button" onClick={onDrop} disabled={busy} aria-label={SPOKEN_WORDS.retake} data-testid="voice-retake" className={MOON_SMALL}>
                <svg aria-hidden viewBox="0 0 20 20" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            )}
          </div>
          {mic.supported ? (
            <MoonMic level={mic.level} active={mic.listening} disabled={typing} onClick={mic.toggle} label={mic.listening ? '言い直しをおわる' : SPOKEN_WORDS.sayAgain} testId="caption-mic">
              {mic.listening ? <StopGlyph /> : <SigilMicGlyph />}
            </MoonMic>
          ) : (
            <span style={{ width: MOON_MIC + 36, height: MOON_MIC + 36 }} />
          )}
          <div className="absolute right-0 top-1/2 -translate-y-1/2">
            <button
              type="button"
              onClick={onSend}
              disabled={!sendable}
              data-testid="voice-send"
              className="relative flex h-14 items-center gap-1.5 overflow-hidden rounded-full px-5 text-[16px] font-bold tracking-[0.12em] text-[#2b1b06] transition active:scale-95 disabled:opacity-45"
              style={{
                background: 'linear-gradient(160deg,#fff4d6 0%,#f1d58f 38%,#c98f3f 100%)',
                boxShadow: '0 0 0 1px rgba(255,236,190,.9),0 0 0 4px rgba(232,205,140,.18),0 10px 26px rgba(201,143,63,.38),inset 0 1px 0 rgba(255,255,255,.7),inset 0 -6px 12px rgba(120,70,20,.25)',
              }}
            >
              {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#2b1b06]/30 border-t-[#2b1b06]" /> : <SendGlyph />}
              {SPOKEN_WORDS.send}
            </button>
          </div>
        </div>
        <p className="mt-2 min-h-[18px] text-center text-[12.5px] tracking-[0.06em] text-[#d9dcf7] [text-shadow:0_1px_4px_#000]" role="status">
          {mic.listening ? SPOKEN_WORDS.saying : mic.supported && !typing ? SPOKEN_WORDS.sayAgain : ''}
        </p>
      </div>
    </div>
  );
}

/**
 * client 2026-12-11: the 魔方陣's light follows the real voice while the phone's recogniser listens. A second, silent
 * stream of the mic feeds a level meter (nothing is recorded or sent). Not on iPhone / iPad: there a second capture can
 * take the mic from the recogniser, so the ring keeps its word pulse (null). It opens a moment after the recogniser has the
 * mic, and any failure — no permission, a busy mic — quietly falls back to the pulse too: the words always come first.
 */
function useVoiceLevel(on: boolean): number | null {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    if (!on || typeof navigator === 'undefined' || currentEnv().os === 'ios' || !navigator.mediaDevices?.getUserMedia) return setLevel(null);
    let stop = false;
    let stream: MediaStream | null = null;
    let close: (() => void) | null = null;
    let tick: ReturnType<typeof setInterval> | null = null;
    const start = setTimeout(() => {
      navigator.mediaDevices
        .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
        .then((s) => {
          if (stop) return s.getTracks().forEach((t) => t.stop());
          stream = s;
          const m = micMeter(s);
          if (!m) return;
          close = m.close;
          tick = setInterval(() => setLevel(Math.min(1, m.level() * 1.6)), 70);
        })
        .catch(() => setLevel(null));
    }, 300);
    return () => {
      stop = true;
      clearTimeout(start);
      if (tick) clearInterval(tick);
      close?.();
      stream?.getTracks().forEach((t) => t.stop());
      setLevel(null);
    };
  }, [on]);
  return level;
}
