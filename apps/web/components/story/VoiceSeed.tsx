'use client';

import { useEffect, useRef, useState } from 'react';
import { getApi } from '@/lib/api';
import { useRecorder } from '@/lib/useRecorder';
import { SigilMicGlyph, StopGlyph } from '@/components/dachi/MoonMic';

/** what the seed screen says (the script's {bati} lines, filled) */
export type VoiceSeedLines = { prep: string; noisy: string; far: string; done: string; /** the mic refused / missing (app-only line, in {bati}'s style) */ micOff?: string };

/** the three pictures of the preparation card (short words: M-R456) */
const PREP = [
  { icon: 'moon', text: '静かな部屋で' },
  { icon: 'near', text: 'スマホは口から、こぶし一つ半' },
  { icon: 'voice', text: 'いつもの声で、ひとりで' },
] as const;

/** the preparation card's pictures, drawn in the app's gold line (no emoji) */
function PrepIcon({ id }: { id: (typeof PREP)[number]['icon'] }) {
  const p = { fill: 'none', stroke: '#f0d48a', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <svg viewBox="0 0 32 32" className="mx-auto h-8 w-8 drop-shadow-[0_0_4px_rgba(240,212,138,.45)]" aria-hidden>
      {id === 'moon' && (
        <>
          <path {...p} d="M20.5 5.5a10.5 10.5 0 1 0 6 16.2A8.5 8.5 0 0 1 20.5 5.5z" />
          <path {...p} strokeWidth={1.2} d="M24 7.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
        </>
      )}
      {id === 'near' && (
        <>
          <rect {...p} x="5" y="6" width="9" height="18" rx="2" />
          <path {...p} d="M8.5 21h2" />
          <path {...p} d="M17 15h9M17 15l2.5-2.5M17 15l2.5 2.5M26 15l-2.5-2.5M26 15l-2.5 2.5" strokeWidth={1.4} />
        </>
      )}
      {id === 'voice' && (
        <>
          <circle {...p} cx="11" cy="12" r="5" />
          <path {...p} d="M3.5 27c.8-5 3.8-7.5 7.5-7.5s6.7 2.5 7.5 7.5" />
          <path {...p} strokeWidth={1.4} d="M20 10.5c1.2 1 1.2 3 0 4M23 8.5c2.4 2 2.4 6 0 8M26 6.5c3.6 3 3.6 9 0 12" />
        </>
      )}
    </svg>
  );
}

/** the seed's flower when the twelfth card is read (drawn: no emoji) */
function SeedFlower() {
  return (
    <svg viewBox="0 0 40 40" className="h-11 w-11 drop-shadow-[0_0_10px_rgba(255,190,220,.7)]" aria-hidden>
      {[0, 72, 144, 216, 288].map((r) => (
        <ellipse key={r} cx="20" cy="11" rx="6" ry="9" fill="#ffc6dd" stroke="#f3a0c4" strokeWidth="1" transform={`rotate(${r} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="4.5" fill="#ffd978" stroke="#e8b94c" strokeWidth="1" />
    </svg>
  );
}
/** the quiet check: 3 s with nothing said; louder than this all along → 「ちょっと、にぎやかだね」 */
const QUIET_MS = 3000;
const NOISY_LEVEL = 0.12;
/** a card read too far from the phone (its loudest stayed under this) → 「いまの、ちょっと遠かった！」 */
const FAR_PEAK = 0.06;
/** what {bati} says when the mic cannot be opened */
export const VOICE_SEED_MIC_OFF = 'マイクが、使えないみたい。スマホの設定でマイクを許可するか、〔あとで〕でも大丈夫だよ！';
/** the karaoke's pace: a read character lights up after this long (it never stops for a misread) */
const MS_PER_CHAR = 170;

async function base64Of(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * M-R456 / M-R457 / M-R469 (D04-S004 声のたね, client 2026-12-09): right after the first kororin, the member reads twelve
 * short cards aloud — a small pot with a glowing seed in the middle, one card at a time under it (big letters); what is
 * read lights gold, karaoke-like, and flies into the seed as motes; the seed grows a little with each card, and after
 * the twelfth it sprouts a small flower. Before: the preparation card (quiet room, a fist and a half, your usual voice)
 * and a 3-second quiet check. Each card can be heard again or read again; a take too quiet asks once more. The takes are
 * kept on the server (/voice/seed) — in the first trip that is all (no voice is made from them: the member sings in
 * their own voice once Obolo Order). Music and sounds are held while it records (the story holds its BGM around it).
 */
export function VoiceSeed({ cards, lines, bati, onDone, onLater }: { cards: string[]; lines: VoiceSeedLines; bati?: string | null; onDone: (media: string[]) => void; /** no voice may be kept for this account (the start-of-app agreement, age): 〔あとで〕 */ onLater: () => void }) {
  // keepSilent: the quiet check records 3 s of nothing on purpose — without it the recorder drops a silent take and the
  // screen waited for it forever (review pass 2); the cards' own loudness is checked here (FAR_PEAK)
  const rec = useRecorder(30, 'other', { keepSilent: true });
  // M-R456: the start-of-app agreement on the voice (and age, media-consent) — without it nothing is recorded
  const [allowed, setAllowed] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    getApi()
      .me()
      .then((m) => live && setAllowed(m.mediaOk !== false))
      .catch(() => live && setAllowed(true));
    return () => {
      live = false;
    };
  }, []);
  /** 「本人の声であること」 checked before the first card (M-R456) */
  const [mine, setMine] = useState(false);
  const [phase, setPhase] = useState<'prep' | 'quiet' | 'read' | 'done'>('prep');
  const [say, setSay] = useState(lines.prep);
  const [n, setN] = useState(0);
  const [took, setTook] = useState<Blob | null>(null);
  const kept = useRef<string[]>([]);
  const peak = useRef(0);
  const quietTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [lit, setLit] = useState(0);

  // the loudest of the take (the meter while recording)
  useEffect(() => {
    if (rec.recording) peak.current = Math.max(peak.current, rec.level);
  }, [rec.level, rec.recording]);

  // the karaoke: the card's letters light one after another while it records
  useEffect(() => {
    if (!(phase === 'read' && rec.recording)) return;
    setLit(0);
    const t0 = Date.now();
    const id = setInterval(() => setLit(Math.floor((Date.now() - t0) / MS_PER_CHAR)), 60);
    return () => clearInterval(id);
  }, [phase, rec.recording, n]);

  // a take ended
  useEffect(() => {
    if (!rec.blob) return;
    const b = rec.blob;
    if (phase === 'quiet') {
      rec.reset();
      if (peak.current > NOISY_LEVEL) {
        setSay(lines.noisy);
        setPhase('prep');
        return;
      }
      setSay('');
      setPhase('read');
      return;
    }
    if (phase === 'read') {
      if (peak.current < FAR_PEAK) {
        setSay(lines.far);
        rec.reset();
        return;
      }
      setSay('');
      setTook(b);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.blob]);
  useEffect(() => () => clearTimeout(quietTimer.current), []);
  // the mic could not be opened (refused, none, another app has it): back to the start with a way out (〔あとで〕)
  const [micOff, setMicOff] = useState(false);
  useEffect(() => {
    if (!rec.fault || rec.fault === 'silent') return;
    clearTimeout(quietTimer.current);
    setMicOff(true);
    setSay(lines.micOff ?? VOICE_SEED_MIC_OFF);
    setPhase('prep');
  }, [rec.fault]);

  const startQuiet = async () => {
    peak.current = 0;
    setSay('');
    setPhase('quiet');
    await rec.start();
    quietTimer.current = setTimeout(() => rec.stop(), QUIET_MS);
  };
  const tapMic = async () => {
    if (rec.recording) return rec.stop();
    peak.current = 0;
    setTook(null);
    await rec.start();
  };
  const keep = async () => {
    const b = took;
    if (!b) return;
    const card = n + 1;
    // kept in the background: the next card comes at once
    void base64Of(b)
      .then((data) => getApi().voiceSeed({ card, audio: { mime: b.type || 'audio/webm', data } }))
      .then((r) => (kept.current[card - 1] = r.id))
      .catch(() => undefined);
    setTook(null);
    rec.reset();
    if (card >= cards.length) {
      setPhase('done');
      setSay(lines.done);
      return;
    }
    setN(card);
  };
  const hear = () => {
    if (!took) return;
    const a = new Audio(URL.createObjectURL(took));
    void a.play().catch(() => undefined);
  };

  const grown = phase === 'done' ? 1 : n / cards.length;
  const text = cards[n] ?? '';
  return (
    <div className="absolute inset-0 z-[60] flex flex-col items-center overflow-y-auto bg-[radial-gradient(ellipse_at_50%_30%,#1b2a5c,#070b1f_70%)] px-5 text-white" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 24px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }} data-testid="voice-seed" data-phase={phase} data-card={n + 1}>
      {say && (
        <div className="mb-4 flex w-full max-w-md items-start gap-2" data-testid="voice-seed-bati">
          {bati && <img src={bati} alt="" className="h-12 w-12 shrink-0 object-contain" />}
          <p className="rounded-2xl bg-white/10 px-4 py-3 text-[15px] font-bold leading-relaxed backdrop-blur">{say}</p>
        </div>
      )}
      {/* the pot and its seed (grows with each card; a flower at the end) */}
      <div className="relative my-2 flex h-44 w-44 items-end justify-center" aria-hidden>
        <div className="absolute bottom-0 h-16 w-32 rounded-b-[40%] rounded-t-md bg-gradient-to-b from-[#a8693a] to-[#5c3418] shadow-lg" />
        <div className="absolute bottom-14 h-3 w-28 rounded-full bg-[#3a2412]" />
        <div className="absolute bottom-16 rounded-full bg-amber-200 shadow-[0_0_24px_8px_rgba(255,214,120,.65)] transition-all duration-700" style={{ width: 14 + grown * 10, height: 14 + grown * 10 }} />
        {grown > 0 && <div className="absolute bottom-[78px] w-1 origin-bottom rounded bg-emerald-400 transition-all duration-700" style={{ height: grown * 56 }} />}
        {phase === 'done' && <div className="absolute bottom-[124px]" style={{ animation: 'seedBloom .9s cubic-bezier(.2,1.6,.4,1) both' }}><SeedFlower /></div>}
        <style>{'@keyframes seedBloom{from{transform:scale(0);opacity:0}to{transform:none;opacity:1}}'}</style>
      </div>

      {phase === 'prep' && (
        <div className="mt-2 w-full max-w-md">
          <div className="grid grid-cols-3 gap-2">
            {PREP.map((p) => (
              <div key={p.text} className="rounded-xl bg-white/10 p-3 text-center text-[12px] font-bold leading-snug">
                <div className="mb-1"><PrepIcon id={p.icon} /></div>
                {p.text}
              </div>
            ))}
          </div>
          {allowed === false ? (
            <>
              <p className="mt-5 text-center text-sm font-bold text-white/80">声のたねは、はじめに声の使い方に同意した人だけ作れます。設定から、いつでも変えられます</p>
              <button type="button" onClick={onLater} className="mt-4 w-full rounded-full border border-white/40 py-3 text-base font-black" data-testid="voice-seed-later">
                あとで
              </button>
            </>
          ) : (
            <>
              <label className="mt-5 flex items-center gap-2 text-sm font-bold text-white/85">
                <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="h-5 w-5 accent-amber-300" data-testid="voice-seed-mine" />
                自分の声で読みます（ほかの人の声ではありません）。声は、設定からいつでも消せます
              </label>
              <button type="button" disabled={!mine || allowed === null} onClick={() => void startQuiet()} className="mt-4 w-full rounded-full bg-amber-300 py-3 text-base font-black text-[#2a1a05] disabled:opacity-40" data-testid="voice-seed-start">
                はじめる
              </button>
              {micOff && (
                <button type="button" onClick={onLater} className="mt-3 w-full rounded-full border border-white/40 py-3 text-base font-black" data-testid="voice-seed-later">
                  あとで
                </button>
              )}
            </>
          )}
        </div>
      )}
      {phase === 'quiet' && (
        <div className="mt-4 w-full max-w-md text-center" data-testid="voice-seed-quiet">
          <p className="mb-3 text-sm font-bold text-white/80">3秒、なにも話さないでね</p>
          <div className="h-3 w-full overflow-hidden rounded-full bg-white/15">
            <div className="h-full bg-emerald-300 transition-[width] duration-100" style={{ width: `${Math.min(100, rec.level * 400)}%` }} />
          </div>
        </div>
      )}
      {phase === 'read' && (
        <div className="mt-2 w-full max-w-md">
          <p className="mb-2 text-center text-xs font-bold text-white/60">
            {n + 1} / {cards.length}
          </p>
          <p className="rounded-2xl bg-white/10 px-4 py-5 text-center text-[22px] font-black leading-relaxed" data-testid="voice-seed-card">
            {[...text].map((ch, k) => (
              <span key={k} className={k < lit && rec.recording ? 'text-amber-300 [text-shadow:0_0_10px_rgba(255,200,90,.9)]' : ''}>
                {ch}
              </span>
            ))}
          </p>
          {!took ? (
            <button type="button" onClick={() => void tapMic()} className={`mx-auto mt-6 flex h-24 w-24 items-center justify-center rounded-full border-2 border-amber-200/80 bg-[radial-gradient(circle_at_50%_35%,#2c3a8c,#0c1240_75%)] transition-shadow ${rec.recording ? 'shadow-[0_0_28px_6px_rgba(255,205,130,.55)]' : 'shadow-[0_0_14px_2px_rgba(255,205,130,.25)]'}`} aria-label={rec.recording ? '止める' : '読む'} data-testid="voice-seed-mic">
              <span className="grid scale-[.7] place-items-center">{rec.recording ? <StopGlyph /> : <SigilMicGlyph />}</span>
            </button>
          ) : (
            <div className="mt-6 flex justify-center gap-2">
              <button type="button" onClick={hear} className="rounded-full border border-white/40 px-4 py-2 text-sm font-bold">
                聴き直す
              </button>
              <button type="button" onClick={() => (setTook(null), rec.reset())} className="rounded-full border border-white/40 px-4 py-2 text-sm font-bold">
                読み直す
              </button>
              <button type="button" onClick={() => void keep()} className="rounded-full bg-amber-300 px-5 py-2 text-sm font-black text-[#2a1a05]" data-testid="voice-seed-next">
                つぎへ
              </button>
            </div>
          )}
          <p className="mt-3 text-center text-xs text-white/60">{rec.recording ? '読みおわったら、もう一度タップ' : 'タップして、読んでね'}</p>
        </div>
      )}
      {phase === 'done' && (
        <div className="mt-4 w-full max-w-md text-center">
          <p className="mb-5 text-lg font-black text-amber-200 [text-shadow:0_0_12px_rgba(255,200,90,.8)]">声のたねが、芽を出した</p>
          <button type="button" onClick={() => onDone(kept.current.filter(Boolean))} className="w-full rounded-full bg-amber-300 py-3 text-base font-black text-[#2a1a05]" data-testid="voice-seed-done">
            つぎへ
          </button>
        </div>
      )}
    </div>
  );
}
