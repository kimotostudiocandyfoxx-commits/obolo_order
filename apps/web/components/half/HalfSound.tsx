'use client';

import {
  HALF_COMPASS_KEYS,
  HALF_SEED_ASK,
  HALF_SEED_CARDS,
  HALF_SEED_COLORS,
  HALF_SEED_HEX,
  HALF_SEED_JA,
  HALF_SEED_WHAT,
  HALF_SONG_BPM,
  halfFeelingOf,
  halfSeedColorOf,
  halfSyncAt,
  halfTempoRatio,
  type HalfCompass,
  type HalfSeedColor,
  type HalfSeedsView,
  type SongView,
} from '@obolo/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SigilMicGlyph, StopGlyph } from '@/components/dachi/MoonMic';
import { getApi } from '@/lib/api';
import { ApiError } from '@/lib/api/types';
import type { DjEngine } from '@/lib/dj/engine';
import { fill, sayText, type Step, type StoryVars } from '@/lib/onboarding/script';
import { useRecorder } from '@/lib/useRecorder';

export type HalfSoundWhat = 'seeds' | 'seedpick' | 'speak' | 'compass' | 'song' | 'radio';
type Say = Extract<Step, { t: 'say' }>;

/** the said line when the member chose 〔おまかせ〕 (HALF-S002) */
const SAID_OMAKASE = 'こんにちは、{bati2}！';
const MS_PER_CHAR = 170;
const FAR_PEAK = 0.06;

async function base64Of(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

/** a code → {bati2}'s plain words (no codes on screen) */
function failWords(e: unknown): string {
  const code = e instanceof ApiError ? e.code : '';
  if (code === 'NO_MANA') return 'マナが足りないみたい。マナジェムが光ったら、また続きから。';
  if (code === 'HALF_MADE') return 'この中級は、1回だけ。もう作ってあるよ。';
  if (code === 'HALF_WAIT') return 'まだ、次の魔法の時間じゃないみたい。';
  if (code === 'CONSENT_REQUIRED') return 'この声は、今は使えないみたい。設定で、声の使い方を確かめてね。';
  if (code === 'NO_SEED') return 'その色のたねは、まだ無いみたい。ほかの色にしよう。';
  if (code === 'COMPASS_UNREADABLE') return 'この曲は、読めなかった。Bluenaから選ぶか、僕にまかせて。';
  return 'うまくいかなかった……。もう一回、やってみよう。';
}

/** the seed as drawn (approved art half-voice-seeds-2: a glowing seed in its colour; grey when there is none) */
function Seed({ color, size = 56, grey }: { color: HalfSeedColor; size?: number; grey?: boolean }) {
  const c = grey ? '#7a7f93' : HALF_SEED_HEX[color];
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden style={{ filter: grey ? 'none' : `drop-shadow(0 0 10px ${c})` }}>
      <ellipse cx="20" cy="22" rx="11" ry="14" fill={c} opacity={grey ? 0.55 : 0.95} />
      <ellipse cx="16" cy="16" rx="3.5" ry="5" fill="#fff" opacity=".55" />
      <path d="M20 8c2-4 6-5 8-4-1 3-4 5-8 4z" fill={grey ? '#9aa0b3' : '#7be0a0'} />
    </svg>
  );
}

/**
 * 半月編 H3 / H4 (story P06, M-R494 / M-R495 / M-R502): the voice (the three seeds, the seed's pick and the kororin
 * read with a feeling), the song (the compass and the 20-second song) and the radio (the two songs joined on the beat),
 * as story steps. The makings are charged as usual and made once (the server keeps it); what they made goes to the
 * story's answers, so a resumed scene finds it.
 */
export function HalfSound({ what, lines, answers, vars, onDone }: { what: HalfSoundWhat; lines?: Step[]; answers: Record<string, string>; vars: StoryVars; onDone: (saved: Record<string, string>) => void }) {
  const b2 = (text: string) => sayText('バティ2', text, vars);
  const wrap = (body: ReactNode) => (
    <div className="absolute inset-0 z-[60] flex flex-col items-center overflow-y-auto bg-[radial-gradient(ellipse_at_50%_30%,#20264f,#070b1f_70%)] px-5 text-white" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 24px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 24px)' }} data-testid={`half-sound-${what}`}>
      {body}
    </div>
  );
  if (what === 'seeds') return wrap(<Seeds vars={vars} b2={b2} onDone={onDone} />);
  if (what === 'seedpick') return wrap(<SeedPick b2={b2} vars={vars} onDone={onDone} />);
  if (what === 'speak') return wrap(<Speak answers={answers} vars={vars} onDone={onDone} />);
  if (what === 'compass') return wrap(<Compass onDone={onDone} />);
  if (what === 'song') return wrap(<Song answers={answers} vars={vars} onDone={onDone} />);
  return wrap(<Radio answers={answers} b2={b2} lines={(lines ?? []).filter((l): l is Say => l.t === 'say')} onDone={onDone} />);
}

function Bubble({ text, pic }: { text: string; pic?: string | null }) {
  return (
    <div className="mb-4 flex w-full max-w-md items-start gap-2" data-testid="half-sound-bati2">
      {pic && <img src={pic} alt="" className="h-12 w-12 shrink-0 object-contain" />}
      <p className="rounded-2xl bg-white/10 px-4 py-3 text-[15px] font-bold leading-relaxed backdrop-blur">{text}</p>
    </div>
  );
}

// --- HALF-S002: the three seeds -----------------------------------------------------------------------------------

function Seeds({ vars, b2, onDone }: { vars: StoryVars; b2: (t: string) => string; onDone: (s: Record<string, string>) => void }) {
  const rec = useRecorder(30, 'other', { keepSilent: true });
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [mine, setMine] = useState(false);
  const [phase, setPhase] = useState<'prep' | 'read' | 'done'>('prep');
  const [ci, setCi] = useState(0);
  const [n, setN] = useState(0);
  const [took, setTook] = useState<Blob | null>(null);
  const [say, setSay] = useState<string | null>(null);
  const [lit, setLit] = useState(0);
  const got = useRef<Record<HalfSeedColor, number>>({ red: 0, blue: 0, yellow: 0 });
  const peak = useRef(0);
  const color = HALF_SEED_COLORS[ci];
  const cards = HALF_SEED_CARDS[color].map((c) => fill(c, vars));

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
  useEffect(() => {
    if (rec.recording) peak.current = Math.max(peak.current, rec.level);
  }, [rec.level, rec.recording]);
  useEffect(() => {
    if (!(phase === 'read' && rec.recording)) return;
    setLit(0);
    const t0 = Date.now();
    const id = setInterval(() => setLit(Math.floor((Date.now() - t0) / MS_PER_CHAR)), 60);
    return () => clearInterval(id);
  }, [phase, rec.recording, n, ci]);
  useEffect(() => {
    if (!rec.blob) return;
    if (peak.current < FAR_PEAK) {
      setSay('いまの、ちょっと遠かった。もう少し近くで！');
      rec.reset();
      return;
    }
    setSay(null);
    setTook(rec.blob);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rec.blob]);
  useEffect(() => {
    if (rec.fault && rec.fault !== 'silent') setSay('マイクが、使えないみたい。スマホの設定でマイクを許可するか、〔あとで〕でも大丈夫。');
  }, [rec.fault]);

  const finish = () => {
    setPhase('done');
    const kept = HALF_SEED_COLORS.filter((c) => got.current[c] > 0);
    onDone({ f_voice_seeds: kept.join(',') });
  };
  const nextSeed = () => {
    setTook(null);
    rec.reset();
    setN(0);
    if (ci + 1 >= HALF_SEED_COLORS.length) return finish();
    setCi(ci + 1);
  };
  const keep = async () => {
    const b = took;
    if (!b) return;
    const card = n + 1;
    const c = color;
    void base64Of(b)
      .then((data) => getApi().halfSeed({ color: c, card, audio: { mime: b.type || 'audio/webm', data } }))
      .then(() => (got.current[c] = Math.max(got.current[c], card)))
      .catch((e) => setSay(failWords(e)));
    setTook(null);
    rec.reset();
    if (card >= cards.length) return nextSeed();
    setN(card);
  };

  if (phase === 'prep')
    return (
      <div className="w-full max-w-md">
        <div className="mb-4 flex justify-center gap-4">
          {HALF_SEED_COLORS.map((c) => (
            <div key={c} className="flex flex-col items-center gap-1 text-xs font-bold">
              <Seed color={c} />
              {HALF_SEED_JA[c]}・{HALF_SEED_WHAT[c]}
            </div>
          ))}
        </div>
        {say && <Bubble text={say} pic={vars.bati2Image} />}
        <div className="grid grid-cols-3 gap-2 text-center text-[12px] font-bold">
          {['静かな部屋で', 'スマホは口から、こぶし一つ半', 'ひとりで'].map((t) => (
            <div key={t} className="rounded-xl bg-white/10 p-3 leading-snug">{t}</div>
          ))}
        </div>
        {allowed === false ? (
          <>
            <p className="mt-5 text-center text-sm font-bold text-white/80">声のたねは、声の使い方に同意した人だけ作れます。設定から、いつでも変えられます</p>
            <button type="button" onClick={() => onDone({ f_voice_seeds: '' })} className="mt-4 w-full rounded-full border border-white/40 py-3 font-black" data-testid="half-seeds-later">
              あとで
            </button>
          </>
        ) : (
          <>
            <label className="mt-5 flex items-center gap-2 text-sm font-bold text-white/85">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="h-5 w-5 accent-amber-300" data-testid="half-seeds-mine" />
              自分の声で読みます（ほかの人の声ではありません）。たねは、設定からいつでも消せます
            </label>
            <button type="button" disabled={!mine || allowed === null} onClick={() => setPhase('read')} className="mt-4 w-full rounded-full bg-amber-300 py-3 font-black text-[#2a1a05] disabled:opacity-40" data-testid="half-seeds-start">
              はじめる
            </button>
            <button type="button" onClick={() => onDone({ f_voice_seeds: '' })} className="mt-3 w-full rounded-full border border-white/30 py-2 text-sm font-bold text-white/80" data-testid="half-seeds-later">
              あとで
            </button>
          </>
        )}
      </div>
    );
  if (phase === 'done') return <p className="mt-10 text-center text-lg font-black text-amber-200">{b2('……3つとも、いいたねだ。')}</p>;
  const text = cards[n] ?? '';
  return (
    <div className="w-full max-w-md" data-color={color} data-card={n + 1}>
      <div className="mb-3 flex items-center justify-center gap-3">
        <Seed color={color} size={64} />
        <div className="text-sm font-black" style={{ color: HALF_SEED_HEX[color] }}>
          {HALF_SEED_JA[color]}のたね・{HALF_SEED_WHAT[color]}
        </div>
      </div>
      {(say ?? HALF_SEED_ASK[color]) && <Bubble text={say ?? HALF_SEED_ASK[color]!} pic={vars.bati2Image} />}
      <p className="mb-2 text-center text-xs font-bold text-white/60">
        {n + 1} / {cards.length}
      </p>
      <p className="rounded-2xl bg-white/10 px-4 py-5 text-center text-[22px] font-black leading-relaxed" data-testid="half-seeds-card">
        {[...text].map((ch, k) => (
          <span key={k} style={k < lit && rec.recording ? { color: HALF_SEED_HEX[color], textShadow: `0 0 10px ${HALF_SEED_HEX[color]}` } : undefined}>
            {ch}
          </span>
        ))}
      </p>
      {!took ? (
        <button type="button" onClick={() => void (rec.recording ? rec.stop() : ((peak.current = 0), rec.start()))} className={`mx-auto mt-6 flex h-24 w-24 items-center justify-center rounded-full border-2 border-white/70 bg-[radial-gradient(circle_at_50%_35%,#3a4290,#0c1240_75%)] ${rec.recording ? 'shadow-[0_0_28px_6px_rgba(220,225,255,.55)]' : ''}`} aria-label={rec.recording ? '止める' : '読む'} data-testid="half-seeds-mic">
          <span className="grid scale-[.7] place-items-center">{rec.recording ? <StopGlyph /> : <SigilMicGlyph />}</span>
        </button>
      ) : (
        <div className="mt-6 flex justify-center gap-2">
          <button type="button" onClick={() => void new Audio(URL.createObjectURL(took)).play().catch(() => undefined)} className="rounded-full border border-white/40 px-4 py-2 text-sm font-bold">
            聴き直す
          </button>
          <button type="button" onClick={() => (setTook(null), rec.reset())} className="rounded-full border border-white/40 px-4 py-2 text-sm font-bold">
            読み直す
          </button>
          <button type="button" onClick={() => void keep()} className="rounded-full bg-amber-300 px-5 py-2 text-sm font-black text-[#2a1a05]" data-testid="half-seeds-next">
            つぎへ
          </button>
        </div>
      )}
      <p className="mt-3 text-center text-xs text-white/60">{rec.recording ? '読みおわったら、もう一度タップ' : 'タップして、読んでね'}</p>
      <button type="button" onClick={nextSeed} className="mx-auto mt-4 block text-xs font-bold text-white/55 underline" data-testid="half-seeds-skip">
        このたねは、あとで
      </button>
    </div>
  );
}

// --- HALF-S002: the seed's pick (a seed with no recording is grey) ------------------------------------------------

function SeedPick({ b2, vars, onDone }: { b2: (t: string) => string; vars: StoryVars; onDone: (s: Record<string, string>) => void }) {
  const [seeds, setSeeds] = useState<HalfSeedsView | null>(null);
  const [rec, setRec] = useState(false);
  useEffect(() => {
    getApi()
      .halfSeeds()
      .then(setSeeds)
      .catch(() => setSeeds({ red: 0, blue: 0, yellow: 0 }));
  }, [rec]);
  if (rec) return <Seeds vars={vars} b2={b2} onDone={() => setRec(false)} />;
  if (!seeds) return <p className="mt-10 text-white/70">…</p>;
  const none = HALF_SEED_COLORS.every((c) => !seeds[c]);
  return (
    <div className="mt-6 w-full max-w-md text-center">
      {none && <Bubble text={b2('まだ、たねが無いみたい。先に、たねを作ろう。')} pic={vars.bati2Image} />}
      <div className="flex justify-center gap-4">
        {HALF_SEED_COLORS.map((c) => (
          <button key={c} type="button" disabled={!seeds[c]} onClick={() => onDone({ f_seed: c })} className="flex flex-col items-center gap-1 rounded-2xl bg-white/10 px-4 py-3 text-sm font-black disabled:opacity-60" data-testid={`half-seed-${c}`}>
            <Seed color={c} grey={!seeds[c]} />〔{HALF_SEED_JA[c]}〕
          </button>
        ))}
      </div>
      {none && (
        <button type="button" onClick={() => setRec(true)} className="mt-5 w-full rounded-full bg-amber-300 py-3 font-black text-[#2a1a05]" data-testid="half-seeds-record">
          たねを作る
        </button>
      )}
    </div>
  );
}

// --- HALF-S002: the kororin, in the seed's voice with the feeling --------------------------------------------------

function Speak({ answers, vars, onDone }: { answers: Record<string, string>; vars: StoryVars; onDone: (s: Record<string, string>) => void }) {
  const [url, setUrl] = useState<string | null>(answers.f_half_voice || null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const said = (answers.f_half_said ?? '').trim();
  const text = (!said || said === 'おまかせ' ? fill(SAID_OMAKASE, vars) : said).slice(0, 80);
  const color = halfSeedColorOf(answers.f_seed) ?? 'red';
  const go = async () => {
    setErr(null);
    try {
      const r = await getApi().halfVoice({ text, feeling: halfFeelingOf(answers.f_feeling), color });
      setUrl(r.url);
    } catch (e) {
      setErr(failWords(e));
    }
  };
  const started = useRef(false);
  useEffect(() => {
    if (started.current || url) return;
    started.current = true;
    void go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const pop = () => {
    if (!url) return;
    setOpen(true);
    void new Audio(url).play().catch(() => undefined);
  };
  return (
    <div className="mt-8 flex w-full max-w-md flex-col items-center">
      {err && <Bubble text={err} pic={vars.bati2Image} />}
      {!url && !err && <p className="text-white/70">…</p>}
      {url && !open && (
        <button type="button" onClick={pop} className="grid h-36 w-36 place-items-center rounded-full bg-[radial-gradient(circle_at_40%_35%,#fff,#d9defc_40%,#8a93d9)] shadow-[0_0_40px_10px_rgba(200,210,255,.6)]" style={{ animation: 'hs-float 2.4s ease-in-out infinite' }} aria-label="コロリン" data-testid="half-kororin">
          <span className="text-xs font-black text-[#1b2156]">タップ</span>
        </button>
      )}
      {url && open && (
        <div className="flex flex-col items-center" data-testid="half-kororin-open">
          <p className="mb-3 max-w-xs rounded-2xl bg-white px-4 py-3 text-center text-base font-black text-[#1b2156]">{text}</p>
          {(vars.lookChibi ?? vars.look) && <img src={vars.lookChibi ?? vars.look} alt="" className="h-40 w-40 object-contain" />}
          <button type="button" onClick={() => void new Audio(url).play().catch(() => undefined)} className="mt-3 rounded-full border border-white/40 px-4 py-2 text-sm font-bold">
            もう一回きく
          </button>
          <button type="button" onClick={() => onDone({ f_half_voice: url })} className="mt-4 w-full rounded-full bg-amber-300 py-3 font-black text-[#2a1a05]" data-testid="half-sound-next">
            つぎへ
          </button>
        </div>
      )}
      {err && (
        <button type="button" onClick={() => void go()} className="mt-2 w-full rounded-full border border-white/40 py-3 font-black">
          もう一回
        </button>
      )}
      <style>{'@keyframes hs-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}'}</style>
    </div>
  );
}

// --- HALF-S004: the compass --------------------------------------------------------------------------------------

function Compass({ onDone }: { onDone: (s: Record<string, string>) => void }) {
  const [mode, setMode] = useState<'ask' | 'link' | 'bluena' | 'spin' | 'cards'>('ask');
  const [link, setLink] = useState('');
  const [songs, setSongs] = useState<SongView[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [cards, setCards] = useState<string[]>([]);
  const read = async (body: { link?: string; songId?: string; omakase?: true }) => {
    setErr(null);
    setMode('spin');
    try {
      const [c] = await Promise.all([getApi().halfCompass(body), new Promise((r) => setTimeout(r, 1400))]);
      setCards(HALF_COMPASS_KEYS.map((k) => (c as HalfCompass)[k]).filter(Boolean));
      setMode('cards');
    } catch (e) {
      setErr(failWords(e));
      setMode('ask');
    }
  };
  useEffect(() => {
    if (mode !== 'bluena' || songs) return;
    getApi()
      .savedSongs()
      .then((s) => setSongs(s as SongView[]))
      .catch(() => setSongs([]));
  }, [mode, songs]);
  return (
    <div className="mt-4 flex w-full max-w-md flex-col items-center">
      <svg viewBox="0 0 100 100" className="mb-4 h-28 w-28" aria-hidden style={{ animation: mode === 'spin' ? 'hs-spin 0.6s linear infinite' : undefined, filter: 'drop-shadow(0 0 10px rgba(242,198,109,.6))' }}>
        <circle cx="50" cy="50" r="44" fill="none" stroke="#f2c66d" strokeWidth="3" />
        <circle cx="50" cy="50" r="36" fill="none" stroke="#f2c66d" strokeWidth="1" opacity=".6" />
        <path d="M50 14 L57 50 L50 86 L43 50 Z" fill="#f2c66d" />
        <path d="M50 14 L57 50 L43 50 Z" fill="#fff4d6" />
      </svg>
      {err && <Bubble text={err} />}
      {mode === 'ask' && (
        <div className="flex w-full flex-col gap-2">
          <button type="button" onClick={() => setMode('link')} className="rounded-full bg-white/15 py-3 font-black" data-testid="half-compass-link">〔リンクを貼る〕</button>
          <button type="button" onClick={() => setMode('bluena')} className="rounded-full bg-white/15 py-3 font-black" data-testid="half-compass-bluena">〔Bluenaから選ぶ〕</button>
          <button type="button" onClick={() => void read({ omakase: true })} className="rounded-full bg-white/15 py-3 font-black" data-testid="half-compass-omakase">〔おまかせ〕</button>
        </div>
      )}
      {mode === 'link' && (
        <div className="w-full">
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" inputMode="url" className="w-full rounded-xl bg-white/10 px-4 py-3 text-base outline-none" data-testid="half-compass-input" />
          <p className="mt-2 text-xs text-white/60">YouTube などのリンク。読むのは、雰囲気の言葉だけ。リンクは、残しません</p>
          <button type="button" disabled={!/^https?:\/\//.test(link.trim())} onClick={() => void read({ link: link.trim() })} className="mt-3 w-full rounded-full bg-amber-300 py-3 font-black text-[#2a1a05] disabled:opacity-40" data-testid="half-compass-read">
            読む
          </button>
        </div>
      )}
      {mode === 'bluena' && (
        <div className="flex w-full flex-col gap-2">
          {songs === null && <p className="text-center text-white/70">…</p>}
          {songs?.length === 0 && <p className="text-center text-sm text-white/70">Bluenaに、まだ曲が無いみたい</p>}
          {songs?.slice(0, 12).map((s) => (
            <button key={s.id} type="button" onClick={() => void read({ songId: s.id })} className="rounded-xl bg-white/10 px-4 py-3 text-left font-bold">
              {s.title}
            </button>
          ))}
          <button type="button" onClick={() => setMode('ask')} className="text-sm text-white/60 underline">もどる</button>
        </div>
      )}
      {mode === 'cards' && (
        <div className="w-full">
          <div className="flex flex-wrap justify-center gap-2" data-testid="half-compass-cards">
            {cards.map((c) => (
              <button key={c} type="button" onClick={() => setCards((x) => x.filter((y) => y !== c))} className="rounded-lg border border-pink-200/70 bg-pink-300/25 px-3 py-2 text-sm font-black text-pink-50" aria-label={`${c}を外す`}>
                〈{c}〉 ×
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-xs text-white/60">いらない札は、タップで外せる</p>
          <button type="button" onClick={() => onDone({ f_compass: JSON.stringify(cards) })} className="mt-4 w-full rounded-full bg-amber-300 py-3 font-black text-[#2a1a05]" data-testid="half-sound-next">
            これでいい
          </button>
        </div>
      )}
      <style>{'@keyframes hs-spin{to{transform:rotate(360deg)}}'}</style>
    </div>
  );
}

// --- HALF-S004: the 中級 song -------------------------------------------------------------------------------------

function Song({ answers, vars, onDone }: { answers: Record<string, string>; vars: StoryVars; onDone: (s: Record<string, string>) => void }) {
  const [song, setSong] = useState<{ id: string; url: string; title: string } | null>(answers.f_half_song ? { id: answers.f_half_song, url: answers.f_half_song_url ?? '', title: answers.f_half_song_title ?? '' } : null);
  const [err, setErr] = useState<string | null>(null);
  const place = answers.f_place_made || answers.f_place || '月の神殿';
  const cards = (() => {
    try {
      return JSON.parse(answers.f_compass ?? '[]') as string[];
    } catch {
      return [];
    }
  })();
  const go = async () => {
    setErr(null);
    try {
      const s = await getApi().halfSong({ cards, place });
      setSong({ id: s.id, url: s.url, title: s.title });
    } catch (e) {
      setErr(failWords(e));
    }
  };
  const started = useRef(false);
  useEffect(() => {
    if (started.current || song) return;
    started.current = true;
    void go();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="mt-6 flex w-full max-w-md flex-col items-center">
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        <span className="rounded-lg border border-emerald-200/70 bg-emerald-300/25 px-3 py-2 text-sm font-black">〈{place}〉</span>
        <span className="rounded-lg border border-amber-200/70 bg-amber-300/25 px-3 py-2 text-sm font-black">〈{fill('{bati2}と{name}', vars)}〉</span>
      </div>
      {err && <Bubble text={err} pic={vars.bati2Image} />}
      {!song && !err && <p className="text-white/70">…</p>}
      {song && (
        <div className="w-full rounded-2xl bg-white/10 p-4 text-center" data-testid="half-song-card">
          {answers.f_half_art && <img src={answers.f_half_art} alt="" className="mx-auto mb-3 h-40 w-40 rounded-xl object-cover" />}
          <p className="mb-2 font-black">{song.title}</p>
          <audio src={song.url} controls autoPlay className="w-full" />
          <p className="mt-2 text-xs text-white/60">20秒・BPM {HALF_SONG_BPM}</p>
          <button type="button" onClick={() => onDone({ f_half_song: song.id, f_half_song_url: song.url, f_half_song_title: song.title })} className="mt-4 w-full rounded-full bg-amber-300 py-3 font-black text-[#2a1a05]" data-testid="half-sound-next">
            つぎへ
          </button>
        </div>
      )}
      {err && (
        <button type="button" onClick={() => void go()} className="mt-2 w-full rounded-full border border-white/40 py-3 font-black">
          もう一回
        </button>
      )}
    </div>
  );
}

// --- HALF-S006: the radio (two songs joined on the beat) ----------------------------------------------------------

type Deck = { url: string; title: string; bpm: number | null };
const PADS = [
  { id: 'clap', label: 'クラップ' },
  { id: 'horn', label: 'ホーン' },
  { id: 'laser', label: 'レーザー' },
  { id: 'impact', label: 'ドン' },
] as const;

/**
 * The 中級 radio: the first trip's song on the left (sped or slowed to 135, the pitch kept), the 中級 song on the right.
 * ① 録音開始 ② 左を再生 ③ シンク (lights 8 beats before the left's end; not pressed → it joins by itself) ④ パッド ⑤ 録音停止.
 * No mana, no circle (the script's note). The program is kept in Bluena (a radio show).
 */
function Radio({ answers, b2, lines, onDone }: { answers: Record<string, string>; b2: (t: string) => string; lines: Say[]; onDone: (s: Record<string, string>) => void }) {
  const [left, setLeft] = useState<Deck | null>(null);
  const [right, setRight] = useState<Deck | null>(null);
  const [engine, setEngine] = useState<DjEngine | null>(null);
  const [step, setStep] = useState(0);
  const [syncLit, setSyncLit] = useState(false);
  const [joined, setJoined] = useState(false);
  const [rightDone, setRightDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const rec = useRef<{ r: MediaRecorder; chunks: Blob[]; t0: number } | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const guide = lines.map((l) => b2(l.text));

  // the two songs: the 中級 one (answers or the newest), the first trip's (the oldest other one; the app's own if none)
  useEffect(() => {
    let live = true;
    void getApi()
      .savedSongs()
      .catch(() => [] as SongView[])
      .then((list) => {
        if (!live) return;
        const all = list as (SongView & { savedAt?: string })[];
        const mid = all.find((s) => s.id === answers.f_half_song) ?? all.find((s) => s.bpm === HALF_SONG_BPM && s.seconds <= 30) ?? null;
        const first = [...all].reverse().find((s) => s.id !== mid?.id) ?? null;
        setRight(mid ? { url: mid.url, title: mid.title, bpm: HALF_SONG_BPM } : answers.f_half_song_url ? { url: answers.f_half_song_url, title: answers.f_half_song_title ?? '', bpm: HALF_SONG_BPM } : { url: '/onboarding/bgm-venus.m4a', title: '金星のテーマ', bpm: null });
        setLeft(first ? { url: first.url, title: first.title, bpm: first.bpm ?? null } : { url: '/onboarding/kimorin-mercury-2.m4a', title: 'KIMORINの推しの歌', bpm: null });
      });
    return () => {
      live = false;
      if (timer.current) clearInterval(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => () => engine?.close(), [engine]);

  /** ① the engine (made on the tap: iOS), both songs loaded, the left at 135; the recorder listens to the mix */
  const startRec = async () => {
    if (!left || !right) return;
    setErr(null);
    try {
      const { DjEngine } = await import('@/lib/dj/engine');
      const e = await DjEngine.create();
      const [a, b] = await Promise.all([fetch(left.url).then((r) => r.arrayBuffer()), fetch(right.url).then((r) => r.arrayBuffer())]);
      await e.load(0, a, { title: left.title, source: 'song', bpm: left.bpm });
      await e.load(1, b, { title: right.title, source: 'song', bpm: right.bpm });
      const bpm0 = e.decks[0].meta?.bpm ?? null;
      e.decks[0].setTempo(halfTempoRatio(bpm0) - 1);
      e.setCrossfader(0);
      const dest = e.ctx.createMediaStreamDestination();
      e.post.connect(dest);
      const r = new MediaRecorder(dest.stream);
      const chunks: Blob[] = [];
      r.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
      r.start(500);
      rec.current = { r, chunks, t0: Date.now() };
      setEngine(e);
      setStep(1);
    } catch {
      setErr('音が、うまく出なかった。もう一回、押してみて。');
    }
  };
  /** ② the left plays; 〔シンク〕 lights 8 beats before its end, and joins by itself at the end */
  const playLeft = () => {
    if (!engine) return;
    engine.decks[0].play();
    setStep(2);
    const d0 = engine.decks[0];
    const at = halfSyncAt(d0.duration, d0.meta?.bpm ?? null);
    timer.current = setInterval(() => {
      const p = d0.position();
      if (p >= at) setSyncLit(true);
      if (!joinedRef.current && p >= d0.duration - (d0.meta?.bpm ? 60 / d0.meta.bpm : 0.5)) sync();
      const d1 = engine.decks[1];
      if (joinedRef.current && d1.playing && d1.position() >= d1.duration - 0.1) {
        d1.pause();
        setRightDone(true);
        setStep(4);
        if (timer.current) clearInterval(timer.current);
      }
    }, 120);
  };
  const joinedRef = useRef(false);
  /** ③ the second song comes in on the beat and the first fades out over 8 beats */
  const sync = () => {
    if (!engine || joinedRef.current) return;
    joinedRef.current = true;
    setJoined(true);
    const d1 = engine.decks[1];
    d1.seek(d1.meta?.firstBeat ?? 0);
    d1.play();
    engine.sync(1);
    const beats = 8 * (60 / HALF_SONG_BPM) * 1000;
    const t0 = performance.now();
    const fade = () => {
      const x = Math.min(1, (performance.now() - t0) / beats);
      engine.setCrossfader(x);
      if (x < 1) requestAnimationFrame(fade);
      else engine.decks[0].pause();
    };
    requestAnimationFrame(fade);
    setStep(3);
  };
  /** ⑤ the program kept (Bluena: a radio show) */
  const stopRec = async () => {
    const r = rec.current;
    if (!r || saving) return;
    setSaving(true);
    engine?.decks.forEach((d) => d.pause());
    const blob: Blob = await new Promise((ok) => {
      r.r.onstop = () => ok(new Blob(r.chunks, { type: r.r.mimeType || 'audio/webm' }));
      r.r.stop();
    });
    const seconds = Math.round((Date.now() - r.t0) / 1000);
    try {
      const api = getApi();
      const up = await api.uploadShow(blob);
      const show = await api.createRadioShow({ mediaId: up.id, title: `${left?.title ?? ''} × ${right?.title ?? ''}`.slice(0, 40) || '中級ラジオ', thumbUrl: answers.f_half_art || null, loop: 'drift', seconds, cues: [], via: 'moon' });
      onDone({ f_half_radio: show.id, f_half_radio_url: show.audioUrl });
    } catch {
      onDone({ f_half_radio: '', f_half_radio_url: URL.createObjectURL(blob) });
    }
  };

  const STEPS = ['録音開始', '左を再生', 'シンク', 'パッド', '録音停止'];
  return (
    <div className="mt-2 flex w-full max-w-md flex-col items-center" data-step={step}>
      <div className="mb-3 flex w-full justify-between gap-1 text-[11px] font-bold" data-testid="half-radio-steps">
        {STEPS.map((s, k) => (
          <span key={s} className={`flex-1 rounded-md px-1 py-1 text-center ${k === step ? 'bg-amber-300 text-[#2a1a05]' : k < step ? 'bg-white/20' : 'bg-white/5 text-white/50'}`}>
            {'①②③④⑤'[k]}{s}
          </span>
        ))}
      </div>
      {guide[Math.min(step, guide.length - 1)] && <Bubble text={guide[Math.min(step, guide.length - 1)]} />}
      {err && <Bubble text={err} />}
      <div className="flex w-full items-center justify-between gap-3">
        {[left, right].map((d, k) => (
          <div key={k} className={`flex-1 rounded-2xl p-3 text-center ${k === 0 ? 'bg-sky-300/15' : 'bg-pink-300/15'}`}>
            <div className={`mx-auto mb-2 h-20 w-20 rounded-full border-4 border-white/30 bg-[repeating-radial-gradient(circle,#111_0_2px,#222_2px_4px)] ${engine?.decks[k].playing ? 'animate-spin' : ''}`} style={{ animationDuration: '1.6s' }} />
            <p className="truncate text-xs font-bold">{d?.title ?? '…'}</p>
            <p className="text-[10px] text-white/60">{k === 0 ? '最初の旅の曲' : '中級の曲'}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid w-full grid-cols-2 gap-2">
        <button type="button" disabled={step !== 0 || !left} onClick={() => void startRec()} className="rounded-full bg-rose-400 py-3 font-black disabled:opacity-35" data-testid="half-radio-rec">● 録音開始</button>
        <button type="button" disabled={step !== 1} onClick={playLeft} className="rounded-full bg-sky-400 py-3 font-black text-[#06243a] disabled:opacity-35" data-testid="half-radio-play">▶ 左を再生</button>
        <button type="button" disabled={step < 2 || joined} onClick={sync} className={`col-span-2 rounded-full py-3 font-black disabled:opacity-35 ${syncLit && !joined ? 'bg-amber-300 text-[#2a1a05] shadow-[0_0_24px_6px_rgba(255,214,120,.6)]' : 'bg-white/15'}`} data-testid="half-radio-sync">
          シンク
        </button>
      </div>
      <div className="mt-3 grid w-full grid-cols-4 gap-2" data-testid="half-radio-pads">
        {PADS.map((p) => (
          <button key={p.id} type="button" disabled={!engine || step < 2} onClick={() => engine && void engine.sampler.play(p.id, engine.beat)} className="aspect-square rounded-xl bg-violet-400/30 text-xs font-black active:bg-violet-300/60 disabled:opacity-35">
            {p.label}
          </button>
        ))}
      </div>
      <button type="button" disabled={!engine || !joined || saving} onClick={() => void stopRec()} className="mt-4 w-full rounded-full bg-white py-3 font-black text-[#1b2156] disabled:opacity-35" data-testid="half-radio-stop">
        ■ 録音停止
      </button>
    </div>
  );
}
